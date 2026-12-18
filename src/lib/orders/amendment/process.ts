import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import { selectDriverSnapshots } from "@/lib/orders/transport";
import { OrderInputError } from "@/lib/orders/order-input";
import { assertFuelAvailableForDealerOrder } from "@/lib/integrations/odoo/warehouse-stock";
import {
  fulfillmentForStation,
  LOADING_WAREHOUSES,
  type LoadingWarehouseKey,
} from "@/lib/integrations/odoo/quotation-contract";
import { OPERATIONAL_DEPOTS, warehouseKeyForDepotCode } from "@/lib/depots/catalog";
import { amendmentBlockedReason, EDITABLE_APPROVAL } from "./eligibility";
import { amendedPfiTotals, linesChanged, type AmendLineInput } from "./pricing";
import {
  computeOrderSettlement,
  unavailableExternalCredit,
  verifiedExternalCredit,
  type OrderSettlement,
} from "@/lib/orders/financial-settlement";
import { resumeBookingIfNeeded } from "@/lib/orders/internal-order-actions";
import { orderStatusAfterReview, toCents } from "@/lib/orders/payments";
import {
  emitOrderLifecycleEvent,
  buildLifecyclePayload,
  lifecycleOrderInclude,
} from "@/lib/orders/lifecycle-notify";
import { logActivity } from "@/lib/activity";
import { notifyOrderChanged } from "@/lib/orders/live";
import { PFI_SIGNATORIES } from "@/lib/company/pfi-settings";
import { resolveOdooPartnerId } from "@/lib/dealers/registry";

export function listAmendmentWarehouses() {
  return OPERATIONAL_DEPOTS.map((d) => ({
    key: d.code as LoadingWarehouseKey,
    name: LOADING_WAREHOUSES[d.code]?.name ?? d.name,
  }));
}

/** Current loading warehouse for an order: assigned depot wins, else station mapping. */
export function resolveOrderWarehouseKey(input: {
  depotCode?: string | null;
  stationCode?: string | null;
}): LoadingWarehouseKey | null {
  if (input.depotCode) {
    const fromDepot = warehouseKeyForDepotCode(input.depotCode);
    if (fromDepot) return fromDepot;
  }
  if (input.stationCode) {
    return fulfillmentForStation(input.stationCode)?.warehouseKey ?? null;
  }
  return null;
}

function parseWarehouseKey(raw: string | null | undefined): LoadingWarehouseKey | null {
  if (!raw) return null;
  return LOADING_WAREHOUSES[raw] ? (raw as LoadingWarehouseKey) : null;
}

export const AMENDMENT_STAGES = [
  "VALIDATE",
  "UPDATE_QUOTATION",
  "REGENERATE_PFI",
  "EVALUATE_FUNDS",
  "BOOKING",
  "SYNC_NOTIFY",
  "DONE",
] as const;

export type AmendmentStage = (typeof AMENDMENT_STAGES)[number];

export type AmendmentSubmission = {
  orderId: string;
  expectedVersion: number;
  reason: string;
  lines: AmendLineInput[];
  driverRecordIds: number[];
  /** LOADING_WAREHOUSES key — when set, retargets Odoo source location + portal depot. */
  warehouseKey?: LoadingWarehouseKey | null;
};

export type AmendmentResultPayload = {
  amendmentId: string | null;
  settlement: OrderSettlement;
  bookingOutcome:
    | "not_applicable"
    | "skipped_insufficient_funds"
    | "awaiting_quotation_approval"
    | "booked"
    | "booking_failed"
    | "skipped_no_force";
  financialOutcome: string;
  odooQuotationNumber: string | null;
  pfiNumber: string | null;
  pfiRevision: number | null;
  revisedTotal: string;
};

function parseStageJson(raw: string): Record<string, { status: string; at?: string; detail?: string }> {
  try {
    return JSON.parse(raw) as Record<string, { status: string; at?: string; detail?: string }>;
  } catch {
    return {};
  }
}

async function setStage(
  processId: string,
  stage: AmendmentStage,
  patch?: { status?: "pending" | "running" | "completed" | "skipped" | "failed"; detail?: string }
) {
  const row = await prisma.orderAmendmentProcess.findUniqueOrThrow({ where: { id: processId } });
  const json = parseStageJson(row.stageJson);
  const status = patch?.status ?? "running";
  json[stage] = {
    status,
    at: new Date().toISOString(),
    ...(patch?.detail ? { detail: patch.detail } : {}),
  };
  await prisma.orderAmendmentProcess.update({
    where: { id: processId },
    data: { stage, stageJson: JSON.stringify(json) },
  });
}

function qtyOf(lines: AmendLineInput[], product: "PMS" | "AGO") {
  return lines.find((l) => l.product === product)?.quantityLitres ?? 0;
}

export async function previewAmendment(orderId: string, revised: AmendLineInput[]) {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    include: {
      lines: true,
      transports: { orderBy: { position: "asc" } },
      proforma: true,
      payments: true,
      dealerOrganization: true,
      station: true,
    },
  });
  if (!order) throw new OrderInputError("Order not found.");
  const blocked = amendmentBlockedReason({
    status: order.status,
    hasQuotation: Boolean(order.odooQuotationId),
    odooApprovalStatus: null,
  });
  if (blocked) throw new OrderInputError(blocked);

  const totals = amendedPfiTotals({
    currentLines: order.lines.map((l) => ({
      product: l.product as "PMS" | "AGO",
      quantityLitres: l.quantityLitres,
      unitPriceExVat: l.unitPriceExVat,
    })),
    revised,
  });

  let external = unavailableExternalCredit();
  try {
    const odoo = getOdooClient();
    const partnerId = resolveOdooPartnerId(order.station.odooPartnerId, order.dealerOrganization.odooPartnerId);
    if (odoo.mode === "live" && partnerId) {
      const credit = await odoo.getPartnerPrepaymentCredit(partnerId);
      if (credit) {
        external = verifiedExternalCredit({
          prepaymentAvailable: credit.prepaymentAvailable,
          prepaymentReserved: credit.prepaymentReserved,
          verifiedAt: credit.verifiedAt,
        });
      }
    }
  } catch {
    external = unavailableExternalCredit("Odoo credit verification failed.");
  }

  const settlement = computeOrderSettlement({
    pfiAmount: totals.total,
    payments: order.payments,
    externalCredit: external,
  });

  return {
    order,
    revisedTotals: totals,
    settlement,
    originalTotal: order.proforma?.amount ?? order.amountDue,
  };
}

export async function submitAmendmentProcess(input: AmendmentSubmission & { actorId: string }) {
  const reason = input.reason.trim();
  if (!reason) throw new OrderInputError("Provide a reason for the amendment.");
  if (reason.length > 500) throw new OrderInputError("Amendment reason must be 500 characters or fewer.");

  const order = await prisma.dealerOrder.findUnique({
    where: { id: input.orderId },
    include: {
      lines: true,
      transports: true,
      proforma: true,
      station: { select: { code: true } },
      depot: { select: { code: true } },
    },
  });
  if (!order) throw new OrderInputError("Order not found.");
  if (order.version !== input.expectedVersion) {
    throw new OrderInputError("This order was updated by someone else. Refresh and try again.");
  }
  const blocked = amendmentBlockedReason({
    status: order.status,
    hasQuotation: Boolean(order.odooQuotationId),
  });
  if (blocked) throw new OrderInputError(blocked);

  const currentWarehouse = resolveOrderWarehouseKey({
    depotCode: order.depot?.code,
    stationCode: order.station.code,
  });
  const requestedWarehouse = parseWarehouseKey(input.warehouseKey ?? currentWarehouse);
  if (!requestedWarehouse) {
    throw new OrderInputError("Select a valid loading warehouse.");
  }
  const warehouseChanged = requestedWarehouse !== currentWarehouse;

  const driverChanged =
    JSON.stringify(order.transports.map((t) => t.odooDriverRecordId).sort()) !==
    JSON.stringify([...input.driverRecordIds].sort());
  const qtyChanged = linesChanged(
    order.lines.map((l) => ({
      product: l.product as "PMS" | "AGO",
      quantityLitres: l.quantityLitres,
      unitPriceExVat: l.unitPriceExVat,
    })),
    input.lines
  );
  if (!qtyChanged && !driverChanged && !warehouseChanged) {
    throw new OrderInputError(
      "No changes detected. Update quantities, the driver, or the loading warehouse before continuing."
    );
  }

  // Pricing sanity only — Odoo driver/capacity/stock checks run in VALIDATE (keeps Confirm fast).
  amendedPfiTotals({
    currentLines: order.lines.map((l) => ({
      product: l.product as "PMS" | "AGO",
      quantityLitres: l.quantityLitres,
      unitPriceExVat: l.unitPriceExVat,
    })),
    revised: input.lines,
  });
  if (!input.driverRecordIds.length) {
    throw new OrderInputError("Select a driver.");
  }

  const idempotencyKey = `amend:${input.orderId}:v${input.expectedVersion}`;
  const existing = await prisma.orderAmendmentProcess.findUnique({ where: { idempotencyKey } });
  if (existing && (existing.status === "QUEUED" || existing.status === "RUNNING" || existing.status === "COMPLETED")) {
    return existing;
  }

  const submission: AmendmentSubmission = {
    orderId: input.orderId,
    expectedVersion: input.expectedVersion,
    reason,
    lines: input.lines.map((l) => ({ product: l.product, quantityLitres: Math.floor(l.quantityLitres) })),
    driverRecordIds: input.driverRecordIds,
    warehouseKey: requestedWarehouse,
  };

  const process = existing
    ? await prisma.orderAmendmentProcess.update({
        where: { id: existing.id },
        data: {
          status: "QUEUED",
          stage: "QUEUED",
          stageJson: "{}",
          submissionJson: JSON.stringify(submission),
          lastError: null,
          resultJson: null,
          requestedById: input.actorId,
          attempts: { increment: 1 },
        },
      })
    : await prisma.orderAmendmentProcess.create({
        data: {
          orderId: input.orderId,
          idempotencyKey,
          status: "QUEUED",
          stage: "QUEUED",
          submissionJson: JSON.stringify(submission),
          requestedById: input.actorId,
        },
      });

  scheduleAmendmentRun(process.id);
  return process;
}

export function scheduleAmendmentRun(processId: string) {
  try {
    after(() => runAmendmentProcess(processId));
  } catch {
    void runAmendmentProcess(processId);
  }
}

export async function getAmendmentProcessStatus(orderId: string, processId?: string) {
  const process = processId
    ? await prisma.orderAmendmentProcess.findFirst({ where: { id: processId, orderId } })
    : await prisma.orderAmendmentProcess.findFirst({
        where: { orderId },
        orderBy: { createdAt: "desc" },
      });
  if (!process) return null;
  return {
    id: process.id,
    status: process.status,
    stage: process.stage,
    stageJson: parseStageJson(process.stageJson),
    lastError: process.lastError,
    result: process.resultJson ? (JSON.parse(process.resultJson) as AmendmentResultPayload) : null,
    completedAt: process.completedAt,
    updatedAt: process.updatedAt,
  };
}

export async function runAmendmentProcess(processId: string) {
  // Stale RUNNING reclaim only after 3 minutes — VALIDATE/Odoo steps often exceed 45s.
  const claimed = await prisma.orderAmendmentProcess.updateMany({
    where: {
      id: processId,
      OR: [
        { status: { in: ["QUEUED", "FAILED"] } },
        { status: "RUNNING", updatedAt: { lt: new Date(Date.now() - 180_000) } },
      ],
    },
    data: { status: "RUNNING", attempts: { increment: 1 }, lastError: null },
  });
  if (claimed.count === 0) return;

  const process = await prisma.orderAmendmentProcess.findUniqueOrThrow({ where: { id: processId } });
  const submission = JSON.parse(process.submissionJson) as AmendmentSubmission;
  const actorId = process.requestedById ?? undefined;

  try {
    await setStage(processId, "VALIDATE", { status: "running" });

    const order = await prisma.dealerOrder.findUnique({
      where: { id: submission.orderId },
      include: {
        lines: true,
        transports: { orderBy: { position: "asc" } },
        proforma: true,
        payments: true,
        dealerOrganization: true,
        station: true,
        depot: { select: { id: true, code: true, name: true } },
      },
    });
    if (!order) throw new OrderInputError("Order not found.");
    if (order.version !== submission.expectedVersion) {
      throw new OrderInputError("This order was updated by someone else. Refresh and try again.");
    }

    const currentWarehouse = resolveOrderWarehouseKey({
      depotCode: order.depot?.code,
      stationCode: order.station.code,
    });
    const targetWarehouse =
      parseWarehouseKey(submission.warehouseKey) ?? currentWarehouse;
    if (!targetWarehouse) {
      throw new OrderInputError("Select a valid loading warehouse.");
    }
    const warehouseChanged = targetWarehouse !== currentWarehouse;
    const targetDepot =
      (await prisma.depot.findUnique({ where: { code: targetWarehouse } })) ??
      (await prisma.depot.findUnique({
        where: { code: LOADING_WAREHOUSES[targetWarehouse].odooWarehouseCode },
      }));
    if (!targetDepot) {
      throw new OrderInputError(
        `Depot record for ${LOADING_WAREHOUSES[targetWarehouse].name} is missing. Ask an admin to sync operational depots.`
      );
    }

    const odoo = getOdooClient();
    let approvalStatus: string | null = null;
    if (order.odooQuotationId && odoo.mode === "live") {
      const q = await odoo.getQuotation(order.odooQuotationId);
      approvalStatus = q?.approvalStatus ?? null;
      if (approvalStatus && !EDITABLE_APPROVAL.has(approvalStatus)) {
        throw new OrderInputError(
          `The Odoo quotation is “${approvalStatus}” and cannot be amended until returned to draft.`
        );
      }
    }

    const blocked = amendmentBlockedReason({
      status: order.status,
      hasQuotation: Boolean(order.odooQuotationId),
      odooApprovalStatus: approvalStatus,
    });
    if (blocked) throw new OrderInputError(blocked);

    const revisedTotals = amendedPfiTotals({
      currentLines: order.lines.map((l) => ({
        product: l.product as "PMS" | "AGO",
        quantityLitres: l.quantityLitres,
        unitPriceExVat: l.unitPriceExVat,
      })),
      revised: submission.lines,
    });

    const drivers = await odoo.listDriverRecords(submission.driverRecordIds);
    const transports = selectDriverSnapshots(drivers, submission.driverRecordIds);
    const totalQty = submission.lines.reduce((s, l) => s + Math.max(0, l.quantityLitres), 0);
    const knownCapacity = transports.reduce((s, t) => s + (t.capacityLitres > 0 ? t.capacityLitres : 0), 0);
    const unknownCapacity = transports.some((t) => t.capacityLitres <= 0);
    if (!unknownCapacity && knownCapacity > 0 && totalQty > knownCapacity) {
      throw new OrderInputError(
        `Total fuel (${totalQty.toLocaleString()} L) exceeds truck capacity (${knownCapacity.toLocaleString()} L).`
      );
    }

    await assertFuelAvailableForDealerOrder({
      stationCode: order.station.code,
      warehouseKey: targetWarehouse,
      lines: submission.lines
        .filter((l) => l.quantityLitres > 0)
        .map((l) => ({ product: l.product, quantityLitres: l.quantityLitres })),
      odooSaleOrderName: order.odooQuotationNumber,
    });

    await setStage(processId, "VALIDATE", { status: "completed" });

    // Snapshot before mutation
    const beforeSnap = {
      pms: order.lines.find((l) => l.product === "PMS")?.quantityLitres ?? 0,
      ago: order.lines.find((l) => l.product === "AGO")?.quantityLitres ?? 0,
      total: order.proforma?.amount ?? order.amountDue,
      warehouseKey: currentWarehouse,
      warehouseName: currentWarehouse ? LOADING_WAREHOUSES[currentWarehouse].name : null,
      transports: order.transports.map((t) => ({
        odooDriverRecordId: t.odooDriverRecordId,
        driverName: t.driverName,
        truckPlate: t.truckPlate,
        capacityLitres: t.capacityLitres,
      })),
    };

    await setStage(processId, "UPDATE_QUOTATION", { status: "running" });
    let odooAmount: string | null = null;
    if (order.odooQuotationId) {
      const saleOrderId = Number(order.odooQuotationId);
      if (!Number.isFinite(saleOrderId)) throw new OrderInputError("Invalid Odoo quotation id.");
      const updated = await odoo.updateDraftQuotation({
        saleOrderId,
        warehouseKey: targetWarehouse,
        lines: submission.lines
          .filter((l) => l.quantityLitres > 0)
          .map((l) => {
            const frozen = order.lines.find((x) => x.product === l.product)?.unitPriceExVat;
            if (!frozen) throw new OrderInputError(`Missing frozen price for ${l.product}.`);
            return {
              product: l.product,
              quantityLitres: l.quantityLitres,
              unitPrice: Number(frozen),
            };
          }),
        trucks: transports.map((t) => ({
          odooDriverRecordId: t.id,
          odooContactId: t.contactId,
          capacityLitres: t.capacityLitres,
        })),
      });
      odooAmount = updated.amountTotal;
      const triCents = Math.round(Number(revisedTotals.total) * 100);
      const odooCents = Math.round(Number(updated.amountTotal) * 100);
      if (Number.isFinite(triCents) && Number.isFinite(odooCents) && Math.abs(triCents - odooCents) > 1) {
        throw new Error(
          `Odoo quotation total KES ${updated.amountTotal} does not match TRI PFI total KES ${revisedTotals.total}. Amendment halted.`
        );
      }
    }
    await setStage(processId, "UPDATE_QUOTATION", {
      status: order.odooQuotationId ? "completed" : "skipped",
      detail: order.odooQuotationId
        ? warehouseChanged
          ? `Warehouse → ${LOADING_WAREHOUSES[targetWarehouse].name}`
          : undefined
        : "No Odoo quotation yet",
    });

    await setStage(processId, "REGENERATE_PFI", { status: "running" });
    const pfi = await regeneratePfiForAmendment({
      orderId: order.id,
      totals: revisedTotals,
      actorId: actorId ?? null,
      currency: order.currency,
      quotationNumber: order.odooQuotationNumber ?? order.reference,
    });
    await setStage(processId, "REGENERATE_PFI", { status: "completed", detail: pfi.number });

    // Apply TRI line + transport mutations + depot retarget + version bump
    const bumped = await prisma.$transaction(async (tx) => {
      const guard = await tx.dealerOrder.updateMany({
        where: { id: order.id, version: submission.expectedVersion },
        data: {
          version: { increment: 1 },
          amountDue: revisedTotals.total,
          depotId: targetDepot.id,
        },
      });
      if (guard.count === 0) throw new OrderInputError("This order was updated by someone else. Refresh and try again.");

      await tx.dealerOrderLine.deleteMany({ where: { orderId: order.id } });
      for (const line of submission.lines.filter((l) => l.quantityLitres > 0)) {
        const price = order.lines.find((l) => l.product === line.product)?.unitPriceExVat;
        await tx.dealerOrderLine.create({
          data: {
            orderId: order.id,
            product: line.product,
            quantityLitres: line.quantityLitres,
            unitPriceExVat: price,
          },
        });
      }
      await tx.dealerOrderTransport.deleteMany({ where: { orderId: order.id } });
      for (const [position, record] of transports.entries()) {
        await tx.dealerOrderTransport.create({
          data: {
            orderId: order.id,
            position,
            odooDriverRecordId: record.id,
            driverName: record.driverName,
            driverNo: record.driverNo,
            driverEpra: record.driverEpra,
            truckPlate: record.truckPlate,
            truckEpra: record.truckEpra,
            capacityLitres: record.capacityLitres,
            odooContactId: record.contactId,
            contactName: record.contactName,
            odooFleetTruckId: record.fleetTruckId,
          },
        });
      }
      return tx.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
    });

    await setStage(processId, "EVALUATE_FUNDS", { status: "running" });
    let external = unavailableExternalCredit();
    try {
      const partnerId = resolveOdooPartnerId(order.station.odooPartnerId, order.dealerOrganization.odooPartnerId);
      if (odoo.mode === "live" && partnerId) {
        const credit = await odoo.getPartnerPrepaymentCredit(partnerId);
        if (credit) {
          external = verifiedExternalCredit({
            prepaymentAvailable: credit.prepaymentAvailable,
            prepaymentReserved: credit.prepaymentReserved,
            verifiedAt: credit.verifiedAt,
          });
        }
      }
    } catch {
      external = unavailableExternalCredit("Odoo credit verification failed.");
    }

    const payments = await prisma.paymentRecord.findMany({ where: { orderId: order.id } });
    const { getCommittedAllocationCents } = await import("@/lib/credit/allocations");
    const allocatedCreditCents = await getCommittedAllocationCents(order.id);
    const settlement = computeOrderSettlement({
      pfiAmount: revisedTotals.total,
      payments,
      allocatedCreditCents,
      additionalCreditCents:
        external.status === "verified" && external.prepaymentAvailable
          ? toCents(external.prepaymentAvailable) ?? 0
          : 0,
      externalCredit: external,
    });

    if (settlement.orderSurplusCents > 0) {
      const { releaseOrderSurplusIfSupported } = await import("@/lib/credit/service");
      await releaseOrderSurplusIfSupported({
        orderId: order.id,
        type: "AMENDMENT_SURPLUS",
        surplusCents: settlement.orderSurplusCents,
      }).catch(() => undefined);
    }

    // Recompute payment-stage status from verified funds vs revised PFI (no booking yet).
    // Unpaid / underfunded after amend is AWAITING_PAYMENT — not PAYMENT_EXCEPTION
    // (exception is for rejected/failed payment reviews, not “needs more money”).
    if (
      [
        "PFI_ISSUED",
        "AWAITING_PAYMENT",
        "PAYMENT_SUBMITTED",
        "PAYMENT_VERIFICATION",
        "PAYMENT_CONFIRMED",
        "PAYMENT_EXCEPTION",
      ].includes(bumped.status)
    ) {
      const reviewed = orderStatusAfterReview({
        totalCents: settlement.pfiValueCents,
        confirmedCents: settlement.receiptedCents,
        waitingCents: settlement.pendingCents,
        balanceCents: Math.max(
          0,
          (settlement.pfiValueCents ?? 0) - settlement.receiptedCents - settlement.pendingCents
        ),
      });
      const nextStatus = reviewed === "PAYMENT_EXCEPTION" ? "AWAITING_PAYMENT" : reviewed;
      if (nextStatus !== bumped.status) {
        await prisma.dealerOrder
          .update({ where: { id: order.id }, data: { status: nextStatus } })
          .catch(() => undefined);
      }
    }

    await setStage(processId, "EVALUATE_FUNDS", {
      status: "completed",
      detail: settlement.financiallyEligibleForBooking ? "Funded" : `Outstanding ${settlement.outstanding}`,
    });

    let bookingOutcome: AmendmentResultPayload["bookingOutcome"] = "not_applicable";
    await setStage(processId, "BOOKING", { status: "running" });
    if (!settlement.financiallyEligibleForBooking) {
      bookingOutcome = "skipped_insufficient_funds";
      await setStage(processId, "BOOKING", {
        status: "skipped",
        detail: "Awaiting payment — booking not attempted",
      });
    } else if (actorId) {
      // Attempt booking only when funded; never auto HOD-approve.
      const beforeStatus = (await prisma.dealerOrder.findUnique({ where: { id: order.id } }))?.status;
      await resumeBookingIfNeeded(order.id, actorId, { force: true });
      const after = await prisma.dealerOrder.findUnique({
        where: { id: order.id },
        select: { status: true, fulfillmentError: true },
      });
      if (after && ["ORDER_BOOKED", "DEPOT_DOCS_RECEIVED", "WAITING_KRA_INVOICE", "KRA_INVOICE_RECEIVED"].includes(after.status)) {
        bookingOutcome = "booked";
        await setStage(processId, "BOOKING", { status: "completed", detail: "Booked" });
      } else if (after?.fulfillmentError && /HOD approval|needs HOD|quotation approval/i.test(after.fulfillmentError)) {
        bookingOutcome = "awaiting_quotation_approval";
        await setStage(processId, "BOOKING", {
          status: "skipped",
          detail: "Funded — awaiting quotation approval",
        });
      } else if (after?.fulfillmentError) {
        bookingOutcome = "booking_failed";
        await setStage(processId, "BOOKING", { status: "failed", detail: after.fulfillmentError });
      } else if (beforeStatus === after?.status) {
        bookingOutcome = "awaiting_quotation_approval";
        await setStage(processId, "BOOKING", {
          status: "skipped",
          detail: "Funded — booking prerequisites not met",
        });
      } else {
        bookingOutcome = "booked";
        await setStage(processId, "BOOKING", { status: "completed" });
      }
    } else {
      bookingOutcome = "skipped_no_force";
      await setStage(processId, "BOOKING", { status: "skipped" });
    }

    await setStage(processId, "SYNC_NOTIFY", { status: "running" });

    const afterSnap = {
      pms: qtyOf(submission.lines, "PMS"),
      ago: qtyOf(submission.lines, "AGO"),
      total: revisedTotals.total,
      warehouseKey: targetWarehouse,
      warehouseName: LOADING_WAREHOUSES[targetWarehouse].name,
      transports: transports.map((t) => ({
        odooDriverRecordId: t.id,
        driverName: t.driverName,
        truckPlate: t.truckPlate,
        capacityLitres: t.capacityLitres,
      })),
    };

    const financialOutcome =
      bookingOutcome === "booked"
        ? settlement.orderSurplusCents > 0
          ? "booked_with_order_surplus"
          : "booked"
        : bookingOutcome === "awaiting_quotation_approval"
          ? "funded_awaiting_approval"
          : settlement.pendingCents > 0
            ? "awaiting_payment_verification"
            : settlement.outstandingCents > 0
              ? "awaiting_payment"
              : "amended";

    const amendment = await prisma.orderAmendment.create({
      data: {
        orderId: order.id,
        reference: `AMD-${order.reference}-V${bumped.version}`,
        fromVersion: submission.expectedVersion,
        toVersion: bumped.version,
        reason: submission.reason,
        actorId: actorId ?? null,
        beforeJson: JSON.stringify(beforeSnap),
        afterJson: JSON.stringify(afterSnap),
        settlementJson: JSON.stringify(settlement),
        odooQuotationNumber: order.odooQuotationNumber,
        pfiNumber: pfi.number,
        pfiRevision: pfi.revision,
        bookingOutcome,
        financialOutcome,
      },
    });

    try {
      const full = await prisma.dealerOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: lifecycleOrderInclude,
      });
      await emitOrderLifecycleEvent(prisma, {
        orderId: order.id,
        type: "ORDER_AMENDED",
        idempotencyKey: `amend:${amendment.id}`,
        source: "amendmentProcess",
        payload: {
          ...buildLifecyclePayload({
            order: full,
            from: order.status,
            to: full.status,
            note: submission.reason,
            occurredAt: amendment.createdAt,
          }),
          amountDue: revisedTotals.total,
        },
      });
    } catch (notifyError) {
      console.error("[amendment] lifecycle emit failed", notifyError);
    }

    await logActivity({
      actorId: actorId ?? null,
      action: "ORDER_AMENDED",
      entity: "DealerOrder",
      entityId: order.id,
      meta: { amendmentId: amendment.id, bookingOutcome, financialOutcome },
    });

    await setStage(processId, "SYNC_NOTIFY", { status: "completed" });
    await setStage(processId, "DONE", { status: "completed" });

    const result: AmendmentResultPayload = {
      amendmentId: amendment.id,
      settlement,
      bookingOutcome,
      financialOutcome,
      odooQuotationNumber: order.odooQuotationNumber,
      pfiNumber: pfi.number,
      pfiRevision: pfi.revision,
      revisedTotal: revisedTotals.total,
    };

    await prisma.orderAmendmentProcess.update({
      where: { id: processId },
      data: {
        status: "COMPLETED",
        stage: "DONE",
        amendmentId: amendment.id,
        resultJson: JSON.stringify(result),
        completedAt: new Date(),
        lastError: null,
      },
    });

    try {
      await notifyOrderChanged(order.id);
    } catch {
      /* best-effort */
    }

    void odooAmount;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.orderAmendmentProcess.update({
      where: { id: processId },
      data: { status: "FAILED", lastError: message.slice(0, 1000) },
    });
  }
}

async function regeneratePfiForAmendment(input: {
  orderId: string;
  totals: { total: string; subtotal: string; vat: string; vatRate: string };
  actorId: string | null;
  currency: string;
  quotationNumber: string;
}) {
  const existing = await prisma.proFormaInvoice.findUnique({ where: { orderId: input.orderId } });
  if (!existing) {
    return prisma.proFormaInvoice.create({
      data: {
        orderId: input.orderId,
        number: input.quotationNumber,
        amount: input.totals.total,
        currency: input.currency,
        subtotal: input.totals.subtotal,
        vatAmount: input.totals.vat,
        vatRate: input.totals.vatRate,
        preparedByName: PFI_SIGNATORIES.preparedBy,
        approvedByName: PFI_SIGNATORIES.approvedBy,
        revision: 1,
        documentPath: null,
      },
    });
  }

  await prisma.proFormaInvoiceRevision.create({
    data: {
      proformaId: existing.id,
      revision: existing.revision,
      number: existing.number,
      amount: existing.amount,
      currency: existing.currency,
      subtotal: existing.subtotal,
      vatAmount: existing.vatAmount,
      vatRate: existing.vatRate,
      documentPath: existing.documentPath,
      issuedAt: existing.issuedAt,
    },
  });

  return prisma.proFormaInvoice.update({
    where: { id: existing.id },
    data: {
      amount: input.totals.total,
      subtotal: input.totals.subtotal,
      vatAmount: input.totals.vat,
      vatRate: input.totals.vatRate,
      revision: existing.revision + 1,
      issuedAt: new Date(),
      documentPath: null,
      preparedByName: PFI_SIGNATORIES.preparedBy,
      approvedByName: PFI_SIGNATORIES.approvedBy,
    },
  });
}
