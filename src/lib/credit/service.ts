/**
 * Customer credit service (Phase 2A).
 * Odoo partner prepayment wallet is source of truth; Neon stores snapshots, audit, allocations.
 */
import type { CreditVerificationStatus, CustomerCreditTxnType, Prisma } from "@prisma/client";
import { resolveOdooPartnerId } from "@/lib/dealers/registry";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import type { PartnerPrepaymentCredit } from "@/lib/integrations/odoo/types";
import {
  computeOrderSettlement,
  unavailableExternalCredit,
  verifiedExternalCredit,
  type ExternalCreditSnapshot,
  type OrderSettlement,
} from "@/lib/orders/financial-settlement";
import { centsToAmount } from "@/lib/orders/payments";
import { formatKes } from "@/lib/orders/money";
import { pendingAdvanceCentsByDealer } from "@/lib/orders/advance-payments";
import { prisma } from "@/lib/prisma";
import { amountToCentsSafe } from "@/lib/credit/money";
import { getCommittedAllocationCents } from "@/lib/credit/allocations";

/** Overview / cache freshness window. Allocate paths still live-refresh from Odoo. */
const STALE_MS = 2 * 60 * 60 * 1000;

export type VerifiedPartnerCredit = {
  dealerOrganizationId: string;
  odooPartnerId: number;
  status: CreditVerificationStatus;
  availableCents: number;
  reservedCents: number;
  creditAvailableCents: number;
  available: string;
  reserved: string;
  verifiedAt: string | null;
  message: string | null;
  allocationSupported: boolean;
  external: ExternalCreditSnapshot;
};

export type DealerCreditOverviewRow = {
  dealerOrganizationId: string;
  dealerName: string;
  stationLabel: string;
  odooPartnerId: number | null;
  odooCode: string;
  totalCreditCents: number;
  availableCents: number;
  reservedCents: number;
  status: CreditVerificationStatus | "UNMAPPED";
  verifiedAt: string | null;
  message: string | null;
  /** Submitted advance payments still awaiting receipt. Not part of available credit. */
  advancePendingCents: number;
};

export type CreditOverviewSummary = {
  /** Verified available only (unknown/unmapped excluded). */
  totalAvailableCents: number;
  /** Verified + stale last-known wallet (available + reserved), counted once per partner. */
  totalCustomerCreditCents: number;
  /** Verified reserved/allocated on Odoo wallets (plus TRI-committed where snap missing). */
  totalAllocatedCents: number;
  dealersWithCredit: number;
  verifiedCount: number;
  staleCount: number;
  unavailableCount: number;
  totalDealers: number;
  advancePaymentsLabel: string;
  /** True when stale last-known balances are included in totalCustomerCreditCents. */
  includesStaleBalances: boolean;
  lastSyncAt: string | null;
  rows: DealerCreditOverviewRow[];
  partialAggregate: boolean;
};

function snapshotToVerified(
  snap: {
    dealerOrganizationId: string;
    odooPartnerId: number;
    status: CreditVerificationStatus;
    availableCents: number;
    reservedCents: number;
    creditAvailableCents: number;
    verifiedAt: Date | null;
    message: string | null;
  },
  allocationSupported: boolean
): VerifiedPartnerCredit {
  const external =
    snap.status === "VERIFIED"
      ? verifiedExternalCredit({
          prepaymentAvailable: centsToAmount(snap.availableCents),
          prepaymentReserved: centsToAmount(snap.reservedCents),
          verifiedAt: snap.verifiedAt?.toISOString() ?? new Date().toISOString(),
          allocatable: allocationSupported,
        })
      : unavailableExternalCredit(snap.message ?? undefined);
  return {
    dealerOrganizationId: snap.dealerOrganizationId,
    odooPartnerId: snap.odooPartnerId,
    status: snap.status,
    availableCents: snap.availableCents,
    reservedCents: snap.reservedCents,
    creditAvailableCents: snap.creditAvailableCents,
    available: centsToAmount(snap.availableCents),
    reserved: centsToAmount(snap.reservedCents),
    verifiedAt: snap.verifiedAt?.toISOString() ?? null,
    message: snap.message,
    allocationSupported,
    external,
  };
}

/** Resolve the Odoo partner for a dealer org (prefer org-level; else first station with partner). */
export async function resolveDealerPartner(dealerOrganizationId: string): Promise<{
  dealerOrganizationId: string;
  dealerName: string;
  stationLabel: string;
  odooPartnerId: number | null;
  odooCode: string;
} | null> {
  const org = await prisma.dealerOrganization.findUnique({
    where: { id: dealerOrganizationId },
    select: {
      id: true,
      name: true,
      odooPartnerId: true,
      odooPartnerExternalId: true,
      stations: {
        select: { name: true, code: true, odooPartnerId: true, odooPartnerExternalId: true },
        orderBy: { name: "asc" },
        take: 8,
      },
    },
  });
  if (!org) return null;
  const stationWithPartner = org.stations.find((s) => s.odooPartnerId != null);
  const partnerId = resolveOdooPartnerId(stationWithPartner?.odooPartnerId, org.odooPartnerId);
  const stationLabel =
    org.stations.length === 0
      ? "—"
      : org.stations.length === 1
        ? org.stations[0].name
        : `${org.stations[0].name} +${org.stations.length - 1}`;
  const odooCode =
    stationWithPartner?.odooPartnerExternalId ||
    org.odooPartnerExternalId ||
    (partnerId != null ? String(partnerId) : "—");
  return {
    dealerOrganizationId: org.id,
    dealerName: org.name,
    stationLabel,
    odooPartnerId: partnerId,
    odooCode,
  };
}

export async function getVerifiedPartnerCredit(
  dealerOrganizationId: string,
  options?: { refresh?: boolean; maxAgeMs?: number }
): Promise<VerifiedPartnerCredit | null> {
  const resolved = await resolveDealerPartner(dealerOrganizationId);
  if (!resolved?.odooPartnerId) return null;
  const maxAge = options?.maxAgeMs ?? STALE_MS;
  const existing = await prisma.creditVerificationSnapshot.findUnique({
    where: {
      dealerOrganizationId_odooPartnerId: {
        dealerOrganizationId,
        odooPartnerId: resolved.odooPartnerId,
      },
    },
  });
  const ageOk =
    existing?.status === "VERIFIED" &&
    existing.verifiedAt &&
    Date.now() - existing.verifiedAt.getTime() < maxAge;
  if (!options?.refresh && ageOk && existing) {
    return snapshotToVerified(existing, true);
  }
  return refreshDealerCredit(dealerOrganizationId);
}

export async function refreshDealerCredit(dealerOrganizationId: string): Promise<VerifiedPartnerCredit | null> {
  const resolved = await resolveDealerPartner(dealerOrganizationId);
  if (!resolved?.odooPartnerId) return null;
  const existing = await prisma.creditVerificationSnapshot.findUnique({
    where: {
      dealerOrganizationId_odooPartnerId: {
        dealerOrganizationId,
        odooPartnerId: resolved.odooPartnerId,
      },
    },
  });
  const odoo = getOdooClient();
  let status: CreditVerificationStatus = "UNAVAILABLE";
  let availableCents = 0;
  let reservedCents = 0;
  let creditAvailableCents = 0;
  let message: string | null = "Customer credit could not be verified against Odoo.";
  let verifiedAt: Date | null = null;
  let allocationSupported = false;

  const preserveLastKnown = (reason: string) => {
    if (!existing?.verifiedAt) return false;
    if (existing.status !== "VERIFIED" && existing.status !== "STALE") return false;
    status = "STALE";
    availableCents = existing.availableCents;
    reservedCents = existing.reservedCents;
    creditAvailableCents = existing.creditAvailableCents;
    verifiedAt = existing.verifiedAt;
    message = reason;
    return true;
  };

  try {
    const credit = await odoo.getPartnerPrepaymentCredit(resolved.odooPartnerId);
    if (credit) {
      status = "VERIFIED";
      availableCents = amountToCentsSafe(credit.prepaymentAvailable);
      reservedCents = amountToCentsSafe(credit.prepaymentReserved);
      creditAvailableCents = amountToCentsSafe(credit.creditAvailable);
      message = null;
      verifiedAt = new Date(credit.verifiedAt);
      allocationSupported = credit.allocationSupported;
    } else {
      preserveLastKnown("Odoo returned no credit payload; showing last-known balance.");
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Odoo credit verification failed.";
    if (!preserveLastKnown(`${errMsg} Showing last-known balance.`)) {
      message = errMsg;
    }
  }

  const snap = await prisma.creditVerificationSnapshot.upsert({
    where: {
      dealerOrganizationId_odooPartnerId: {
        dealerOrganizationId,
        odooPartnerId: resolved.odooPartnerId,
      },
    },
    create: {
      dealerOrganizationId,
      odooPartnerId: resolved.odooPartnerId,
      status,
      availableCents,
      reservedCents,
      creditAvailableCents,
      message,
      verifiedAt,
    },
    update: {
      status,
      availableCents,
      reservedCents,
      creditAvailableCents,
      message,
      verifiedAt,
    },
  });

  if (status === "VERIFIED") {
    const openKey = `opening:${dealerOrganizationId}:${resolved.odooPartnerId}:${verifiedAt?.toISOString().slice(0, 10) ?? "na"}`;
    await prisma.customerCreditTransaction
      .upsert({
        where: { idempotencyKey: openKey },
        create: {
          dealerOrganizationId,
          odooPartnerId: resolved.odooPartnerId,
          type: "OPENING_SNAPSHOT",
          amountCents: availableCents,
          note: "Verified Odoo prepayment available balance",
          idempotencyKey: openKey,
        },
        update: {},
      })
      .catch(() => undefined);
  }

  return snapshotToVerified(snap, allocationSupported);
}

const SYNC_UPSERT_CONCURRENCY = 8;

async function mapPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>) {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        await worker(items[i]!);
      }
    })
  );
}

/**
 * Sync-all: one Odoo `res.partner` read for every distinct partner, then parallel Neon upserts.
 * Much faster than N sequential refreshDealerCredit round-trips.
 */
export async function refreshAllDealerCredits(
  partners: Array<{ dealerOrganizationId: string; odooPartnerId: number }>
): Promise<void> {
  if (partners.length === 0) return;
  const odoo = getOdooClient();
  const partnerIds = [...new Set(partners.map((p) => p.odooPartnerId))];

  let byPartner = new Map<number, PartnerPrepaymentCredit>();
  let batchError: string | null = null;
  try {
    byPartner = await odoo.getPartnersPrepaymentCredit(partnerIds);
  } catch (err) {
    batchError = err instanceof Error ? err.message : "Odoo credit verification failed.";
  }

  const existingRows = await prisma.creditVerificationSnapshot.findMany({
    where: {
      OR: partners.map((p) => ({
        dealerOrganizationId: p.dealerOrganizationId,
        odooPartnerId: p.odooPartnerId,
      })),
    },
  });
  const existingByKey = new Map(
    existingRows.map((s) => [`${s.dealerOrganizationId}:${s.odooPartnerId}`, s] as const)
  );

  await mapPool(partners, SYNC_UPSERT_CONCURRENCY, async (p) => {
    const existing = existingByKey.get(`${p.dealerOrganizationId}:${p.odooPartnerId}`);
    const credit = byPartner.get(p.odooPartnerId) ?? null;

    let status: CreditVerificationStatus = "UNAVAILABLE";
    let availableCents = 0;
    let reservedCents = 0;
    let creditAvailableCents = 0;
    let message: string | null = batchError ?? "Customer credit could not be verified against Odoo.";
    let verifiedAt: Date | null = null;

    const preserveLastKnown = (reason: string) => {
      if (!existing?.verifiedAt) return false;
      if (existing.status !== "VERIFIED" && existing.status !== "STALE") return false;
      status = "STALE";
      availableCents = existing.availableCents;
      reservedCents = existing.reservedCents;
      creditAvailableCents = existing.creditAvailableCents;
      verifiedAt = existing.verifiedAt;
      message = reason;
      return true;
    };

    if (credit) {
      status = "VERIFIED";
      availableCents = amountToCentsSafe(credit.prepaymentAvailable);
      reservedCents = amountToCentsSafe(credit.prepaymentReserved);
      creditAvailableCents = amountToCentsSafe(credit.creditAvailable);
      message = null;
      verifiedAt = new Date(credit.verifiedAt);
    } else if (batchError) {
      preserveLastKnown(`${batchError} Showing last-known balance.`);
    } else {
      preserveLastKnown("Odoo returned no credit payload; showing last-known balance.");
    }

    await prisma.creditVerificationSnapshot
      .upsert({
        where: {
          dealerOrganizationId_odooPartnerId: {
            dealerOrganizationId: p.dealerOrganizationId,
            odooPartnerId: p.odooPartnerId,
          },
        },
        create: {
          dealerOrganizationId: p.dealerOrganizationId,
          odooPartnerId: p.odooPartnerId,
          status,
          availableCents,
          reservedCents,
          creditAvailableCents,
          message,
          verifiedAt,
        },
        update: {
          status,
          availableCents,
          reservedCents,
          creditAvailableCents,
          message,
          verifiedAt,
        },
      })
      .catch(() => null);

    if (status === "VERIFIED" && verifiedAt) {
      const openKey = `opening:${p.dealerOrganizationId}:${p.odooPartnerId}:${verifiedAt.toISOString().slice(0, 10)}`;
      await prisma.customerCreditTransaction
        .upsert({
          where: { idempotencyKey: openKey },
          create: {
            dealerOrganizationId: p.dealerOrganizationId,
            odooPartnerId: p.odooPartnerId,
            type: "OPENING_SNAPSHOT",
            amountCents: availableCents,
            note: "Verified Odoo prepayment available balance",
            idempotencyKey: openKey,
          },
          update: {},
        })
        .catch(() => undefined);
    }
  });
}

/** Batched overview: one partner per dealer org (no station double-count). */
export async function listDealerCreditOverview(input?: {
  q?: string;
  status?: "all" | "VERIFIED" | "UNAVAILABLE" | "STALE" | "UNMAPPED";
  dealerOrganizationId?: string;
  refreshAll?: boolean;
  limit?: number;
  offset?: number;
}): Promise<CreditOverviewSummary & { dealerOptions: Array<{ id: string; name: string }> }> {
  const q = input?.q?.trim().toLowerCase() ?? "";
  const orgs = await prisma.dealerOrganization.findMany({
    select: {
      id: true,
      name: true,
      odooPartnerId: true,
      odooPartnerExternalId: true,
      stations: {
        select: { name: true, odooPartnerId: true, odooPartnerExternalId: true },
        orderBy: { name: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });
  const dealerOptions = orgs.map((o) => ({ id: o.id, name: o.name }));

  // Distinct partners: group orgs that share the same Odoo partner.
  const byPartner = new Map<number, typeof orgs>();
  const unmapped: typeof orgs = [];
  for (const org of orgs) {
    const station = org.stations.find((s) => s.odooPartnerId != null);
    const partnerId = resolveOdooPartnerId(station?.odooPartnerId, org.odooPartnerId);
    if (partnerId == null) {
      unmapped.push(org);
      continue;
    }
    const list = byPartner.get(partnerId) ?? [];
    list.push(org);
    byPartner.set(partnerId, list);
  }

  if (input?.refreshAll) {
    const targets = [...byPartner.entries()].map(([odooPartnerId, group]) => ({
      dealerOrganizationId: group[0]!.id,
      odooPartnerId,
    }));
    await refreshAllDealerCredits(targets).catch(() => null);
  }

  const snapshots = await prisma.creditVerificationSnapshot.findMany();
  const snapByPartner = new Map(snapshots.map((s) => [s.odooPartnerId, s]));

  const rows: DealerCreditOverviewRow[] = [];
  let partialAggregate = false;

  for (const [partnerId, group] of byPartner) {
    // Prefer org whose snapshot exists; else first by name.
    const primary = group[0];
    const snap = snapByPartner.get(partnerId);
    let status: DealerCreditOverviewRow["status"] = snap?.status ?? "UNAVAILABLE";
    if (snap?.status === "VERIFIED" && snap.verifiedAt && Date.now() - snap.verifiedAt.getTime() > STALE_MS) {
      status = "STALE";
    }
    const stationLabel =
      group.length > 1
        ? `${group[0].stations[0]?.name ?? group[0].name} (+${group.length - 1} orgs)`
        : group[0].stations.length <= 1
          ? group[0].stations[0]?.name ?? "—"
          : `${group[0].stations[0].name} +${group[0].stations.length - 1}`;
    if (group.length > 1) partialAggregate = true;

    rows.push({
      dealerOrganizationId: primary.id,
      dealerName: group.map((g) => g.name).join(" / "),
      stationLabel,
      odooPartnerId: partnerId,
      odooCode:
        group[0].stations.find((s) => s.odooPartnerExternalId)?.odooPartnerExternalId ||
        group[0].odooPartnerExternalId ||
        String(partnerId),
      totalCreditCents: (snap?.availableCents ?? 0) + (snap?.reservedCents ?? 0),
      availableCents: snap?.availableCents ?? 0,
      reservedCents: snap?.reservedCents ?? 0,
      status,
      verifiedAt: snap?.verifiedAt?.toISOString() ?? null,
      message: snap?.message ?? (snap ? null : "Not synced yet"),
      advancePendingCents: 0,
    });
  }

  for (const org of unmapped) {
    rows.push({
      dealerOrganizationId: org.id,
      dealerName: org.name,
      stationLabel: org.stations[0]?.name ?? "—",
      odooPartnerId: null,
      odooCode: "—",
      totalCreditCents: 0,
      availableCents: 0,
      reservedCents: 0,
      status: "UNMAPPED",
      verifiedAt: null,
      message: "No Odoo partner mapped",
      advancePendingCents: 0,
    });
  }

  let filtered = rows;
  if (q) {
    filtered = rows.filter(
      (r) =>
        r.dealerName.toLowerCase().includes(q) ||
        r.stationLabel.toLowerCase().includes(q) ||
        r.odooCode.toLowerCase().includes(q) ||
        String(r.odooPartnerId ?? "").includes(q)
    );
  }
  if (input?.dealerOrganizationId) {
    filtered = filtered.filter((r) => r.dealerOrganizationId === input.dealerOrganizationId);
  }
  if (input?.status && input.status !== "all") {
    filtered = filtered.filter((r) => r.status === input.status);
  }

  filtered.sort((a, b) => a.dealerName.localeCompare(b.dealerName));
  const offset = input?.offset ?? 0;
  const limit = input?.limit ?? 50;
  const advanceByDealer = await pendingAdvanceCentsByDealer();
  let advancePendingTotal = 0;
  for (const cents of advanceByDealer.values()) advancePendingTotal += cents;
  const page = filtered.slice(offset, offset + limit).map((row) => ({
    ...row,
    advancePendingCents: advanceByDealer.get(row.dealerOrganizationId) ?? 0,
  }));

  const verifiedOnly = rows.filter((r) => r.status === "VERIFIED");
  const known = rows.filter((r) => r.status === "VERIFIED" || r.status === "STALE");
  const staleRows = rows.filter((r) => r.status === "STALE");
  const lastSyncMs = known.reduce((max, r) => {
    const t = r.verifiedAt ? Date.parse(r.verifiedAt) : 0;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);

  return {
    // KPI Available / dealers-with-credit use last-known (verified + stale).
    // Confirm Payment / allocate still live-refresh before committing C.
    totalAvailableCents: known.reduce((s, r) => s + r.availableCents, 0),
    totalCustomerCreditCents: known.reduce((s, r) => s + r.totalCreditCents, 0),
    totalAllocatedCents: known.reduce((s, r) => s + r.reservedCents, 0),
    dealersWithCredit: known.filter((r) => r.availableCents > 0).length,
    verifiedCount: verifiedOnly.length,
    staleCount: staleRows.length,
    unavailableCount: rows.filter((r) => r.status === "UNAVAILABLE" || r.status === "UNMAPPED").length,
    totalDealers: filtered.length,
    advancePaymentsLabel: formatKes(centsToAmount(advancePendingTotal)),
    includesStaleBalances: staleRows.length > 0,
    lastSyncAt: lastSyncMs > 0 ? new Date(lastSyncMs).toISOString() : null,
    rows: page,
    partialAggregate,
    dealerOptions,
  };
}

/** Orders that have committed credit allocations for a dealer. */
export async function listCreditFundedOrders(dealerOrganizationId: string, limit = 40) {
  const rows = await prisma.creditAllocation.findMany({
    where: {
      dealerOrganizationId,
      status: { in: ["COMMITTED", "PENDING"] },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      order: {
        select: {
          id: true,
          reference: true,
          status: true,
          amountDue: true,
          createdAt: true,
        },
      },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    amountCents: r.amountCents,
    amount: centsToAmount(r.amountCents),
    status: r.status,
    orderId: r.orderId,
    orderReference: r.order.reference,
    orderStatus: r.order.status,
    orderAmount: r.order.amountDue,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listCreditTransactions(
  dealerOrganizationId: string,
  limit = 50
): Promise<
  Array<{
    id: string;
    type: CustomerCreditTxnType;
    amountCents: number;
    amount: string;
    orderId: string | null;
    note: string | null;
    odooLedgerId: number | null;
    odooSourceRef: string | null;
    createdAt: string;
  }>
> {
  const rows = await prisma.customerCreditTransaction.findMany({
    where: { dealerOrganizationId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    amountCents: r.amountCents,
    amount: centsToAmount(r.amountCents),
    orderId: r.orderId,
    note: r.note,
    odooLedgerId: r.odooLedgerId,
    odooSourceRef: r.odooSourceRef,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listOdooLedgerHistory(dealerOrganizationId: string, limit = 40) {
  const resolved = await resolveDealerPartner(dealerOrganizationId);
  if (!resolved?.odooPartnerId) return [];
  const odoo = getOdooClient();
  if (!("listPartnerPrepaymentLedger" in odoo) || typeof odoo.listPartnerPrepaymentLedger !== "function") {
    return [];
  }
  try {
    return await odoo.listPartnerPrepaymentLedger(resolved.odooPartnerId, limit);
  } catch {
    return [];
  }
}

/**
 * Record surplus after amendment / overpay. Prefer Odoo balance as truth;
 * always write an idempotent Neon audit row. Does not invent allocatable credit.
 */
export async function releaseOrderSurplusIfSupported(input: {
  orderId: string;
  type: "AMENDMENT_SURPLUS" | "OVERPAYMENT_SURPLUS";
  surplusCents: number;
  paymentId?: string | null;
}): Promise<{ recorded: boolean; allocatable: boolean; message: string }> {
  if (input.surplusCents <= 0) {
    return { recorded: false, allocatable: false, message: "No surplus" };
  }
  const order = await prisma.dealerOrder.findUnique({
    where: { id: input.orderId },
    include: {
      dealerOrganization: { select: { id: true, odooPartnerId: true } },
      station: { select: { odooPartnerId: true } },
    },
  });
  if (!order) return { recorded: false, allocatable: false, message: "Order not found" };
  const partnerId = resolveOdooPartnerId(order.station.odooPartnerId, order.dealerOrganization.odooPartnerId);
  if (!partnerId) {
    return { recorded: false, allocatable: false, message: "No Odoo partner" };
  }

  const idempotencyKey = `surplus:${input.type}:${input.orderId}:${input.surplusCents}`;
  const existing = await prisma.customerCreditTransaction.findUnique({ where: { idempotencyKey } });
  if (existing) {
    return { recorded: true, allocatable: true, message: "Already recorded" };
  }

  // Refresh partner credit so available reflects post-amend SO-linked prepayment release in Odoo.
  await refreshDealerCredit(order.dealerOrganizationId).catch(() => null);

  await prisma.customerCreditTransaction.create({
    data: {
      dealerOrganizationId: order.dealerOrganizationId,
      odooPartnerId: partnerId,
      type: input.type,
      amountCents: input.surplusCents,
      orderId: order.id,
      paymentId: input.paymentId ?? null,
      note: `${input.type === "AMENDMENT_SURPLUS" ? "Amendment" : "Overpayment"} surplus eligible as customer credit`,
      idempotencyKey,
      odooSaleOrderId: order.odooQuotationId ? Number(order.odooQuotationId) || null : null,
    },
  });

  return {
    recorded: true,
    allocatable: true,
    message: "Surplus audit recorded; Odoo partner balance is source of truth",
  };
}

/**
 * Allocate customer credit to an order only when fully fundable after this allocation.
 * amountCents should be min(C, V − R − A_existing). Creates Odoo ledger reservation when supported.
 */
export async function allocateCreditToOrder(input: {
  orderId: string;
  amountCents: number;
  idempotencyKey: string;
}): Promise<{
  ok: boolean;
  allocationId?: string;
  status?: string;
  message: string;
  settlement?: OrderSettlement;
}> {
  const amountCents = Math.max(0, Math.floor(input.amountCents));
  if (amountCents <= 0) {
    return { ok: false, message: "Allocation amount must be positive." };
  }

  const existing = await prisma.creditAllocation.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing?.status === "COMMITTED") {
    const settlement = await settlementForOrder(input.orderId);
    return {
      ok: true,
      allocationId: existing.id,
      status: existing.status,
      message: "Already allocated",
      settlement,
    };
  }

  const order = await prisma.dealerOrder.findUnique({
    where: { id: input.orderId },
    include: {
      proforma: true,
      payments: true,
      dealerOrganization: true,
      station: { select: { odooPartnerId: true } },
    },
  });
  if (!order) return { ok: false, message: "Order not found" };
  const partnerId = resolveOdooPartnerId(order.station.odooPartnerId, order.dealerOrganization.odooPartnerId);
  if (!partnerId) return { ok: false, message: "No Odoo partner mapped for this dealer." };

  const credit = await refreshDealerCredit(order.dealerOrganizationId);
  const allocatedBefore = await getCommittedAllocationCents(order.id);
  const settlementBefore = computeOrderSettlement({
    pfiAmount: order.proforma?.amount ?? order.amountDue,
    payments: order.payments,
    allocatedCreditCents: allocatedBefore,
    additionalCreditCents: credit?.availableCents ?? 0,
    externalCredit: credit?.external ?? unavailableExternalCredit(),
  });

  // Only allocate when this receipt+credit projects full funding (R + A + amount >= V).
  const projected = settlementBefore.receiptedCents + allocatedBefore + amountCents;
  const v = settlementBefore.pfiValueCents;
  if (v == null || projected < v) {
    return {
      ok: false,
      message: "Credit is only allocated when the order is fully fundable (R + C ≥ V).",
      settlement: settlementBefore,
    };
  }
  const maxAlloc = Math.min(credit?.availableCents ?? 0, Math.max(0, v - settlementBefore.receiptedCents - allocatedBefore));
  if (amountCents > maxAlloc) {
    return {
      ok: false,
      message: `Allocation capped at ${centsToAmount(maxAlloc)}.`,
      settlement: settlementBefore,
    };
  }
  if (!credit?.allocationSupported) {
    return {
      ok: false,
      message: "Odoo credit allocation is not available. Receipt was kept; retry credit later.",
      settlement: settlementBefore,
    };
  }

  const saleOrderId = order.odooQuotationId ? Number(order.odooQuotationId) : NaN;
  if (!Number.isFinite(saleOrderId)) {
    return { ok: false, message: "Order has no Odoo sales order id for credit reservation." };
  }

  const pending = await prisma.creditAllocation.upsert({
    where: { idempotencyKey: input.idempotencyKey },
    create: {
      dealerOrganizationId: order.dealerOrganizationId,
      orderId: order.id,
      odooPartnerId: partnerId,
      amountCents,
      status: "PENDING",
      odooSaleOrderId: saleOrderId,
      idempotencyKey: input.idempotencyKey,
    },
    update: {
      amountCents,
      status: "PENDING",
      failureMessage: null,
    },
  });

  const odoo = getOdooClient();
  try {
    if (!("createPrepaymentReservation" in odoo) || typeof odoo.createPrepaymentReservation !== "function") {
      throw new Error("Odoo client does not support prepayment reservation.");
    }
    const { ledgerId } = await odoo.createPrepaymentReservation({
      partnerId,
      amount: amountCents / 100,
      saleOrderId,
      sourceRef: input.idempotencyKey,
      notes: `TRI allocate to order ${order.reference}`,
    });

    const committed = await prisma.creditAllocation.update({
      where: { id: pending.id },
      data: {
        status: "COMMITTED",
        odooLedgerId: ledgerId,
        committedAt: new Date(),
        failureMessage: null,
      },
    });

    await prisma.customerCreditTransaction.create({
      data: {
        dealerOrganizationId: order.dealerOrganizationId,
        odooPartnerId: partnerId,
        type: "ALLOCATION",
        amountCents: -amountCents,
        orderId: order.id,
        odooLedgerId: ledgerId,
        odooSaleOrderId: saleOrderId,
        odooSourceRef: input.idempotencyKey,
        note: `Allocated to ${order.reference}`,
        idempotencyKey: `alloc-txn:${input.idempotencyKey}`,
      },
    }).catch(() => undefined);

    await refreshDealerCredit(order.dealerOrganizationId).catch(() => null);
    const settlement = await settlementForOrder(order.id);
    return {
      ok: true,
      allocationId: committed.id,
      status: committed.status,
      message: "Credit allocated",
      settlement,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Credit allocation failed.";
    await prisma.creditAllocation.update({
      where: { id: pending.id },
      data: { status: "FAILED", failureMessage: msg },
    });
    return { ok: false, allocationId: pending.id, status: "FAILED", message: msg, settlement: settlementBefore };
  }
}

export async function settlementForOrder(orderId: string): Promise<OrderSettlement> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    include: { proforma: true, payments: true },
  });
  if (!order) {
    return computeOrderSettlement({ pfiAmount: null, payments: [] });
  }
  const allocatedCreditCents = await getCommittedAllocationCents(orderId);
  const credit = await getVerifiedPartnerCredit(order.dealerOrganizationId, { refresh: false });
  return computeOrderSettlement({
    pfiAmount: order.proforma?.amount ?? order.amountDue,
    payments: order.payments,
    allocatedCreditCents,
    additionalCreditCents: credit?.availableCents ?? 0,
    externalCredit: credit?.external ?? unavailableExternalCredit(),
  });
}

export type CreditCheckForPayment = {
  credit: VerifiedPartnerCredit | null;
  settlement: OrderSettlement;
  /** Amount of C to allocate if this payment amount is confirmed (only when fully fundable). */
  suggestedAllocationCents: number;
  fullyFundableWithCredit: boolean;
};

export async function creditCheckForPaymentConfirm(input: {
  orderId: string;
  /** Projected confirmed receipt amount for this payment (cents). */
  thisPaymentCents: number;
}): Promise<CreditCheckForPayment> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: input.orderId },
    include: { proforma: true, payments: true },
  });
  if (!order) {
    return {
      credit: null,
      settlement: computeOrderSettlement({ pfiAmount: null, payments: [] }),
      suggestedAllocationCents: 0,
      fullyFundableWithCredit: false,
    };
  }
  const credit = await getVerifiedPartnerCredit(order.dealerOrganizationId, { refresh: true });
  const allocatedCreditCents = await getCommittedAllocationCents(order.id);
  // Project this payment as verified for settlement preview.
  const projectedPayments = order.payments.map((p) => ({ ...p }));
  // thisPaymentCents is applied as additional receipted in projection math below.
  const base = computeOrderSettlement({
    pfiAmount: order.proforma?.amount ?? order.amountDue,
    payments: projectedPayments,
    allocatedCreditCents,
    additionalCreditCents: credit?.availableCents ?? 0,
    externalCredit: credit?.external ?? unavailableExternalCredit(),
  });
  const receiptedAfter = base.receiptedCents + Math.max(0, input.thisPaymentCents);
  const v = base.pfiValueCents ?? 0;
  const need = Math.max(0, v - receiptedAfter - allocatedCreditCents);
  const suggestedAllocationCents = Math.min(credit?.availableCents ?? 0, need);
  const fullyFundableWithCredit = receiptedAfter + allocatedCreditCents + suggestedAllocationCents >= v && v > 0;

  const settlement = computeOrderSettlement({
    pfiAmount: order.proforma?.amount ?? order.amountDue,
    payments: order.payments,
    allocatedCreditCents,
    additionalCreditCents: credit?.availableCents ?? 0,
    externalCredit: credit?.external ?? unavailableExternalCredit(),
  });

  return { credit, settlement, suggestedAllocationCents, fullyFundableWithCredit };
}

/**
 * After PFI is ready (or any settlement change): if live C covers outstanding need,
 * allocate then leave booking to resumeBookingIfNeeded. Same gates as post-receipt allocate.
 */
export async function evaluateOrderCreditSettlement(orderId: string): Promise<{
  allocated: boolean;
  amountCents: number;
  message: string;
  settlement: OrderSettlement;
}> {
  const settlement = await settlementForOrder(orderId);
  const v = settlement.pfiValueCents;
  if (v == null || v <= 0) {
    return { allocated: false, amountCents: 0, message: "No PFI value", settlement };
  }
  const need = Math.max(0, v - settlement.receiptedCents - settlement.allocatedCreditCents);
  if (need <= 0) {
    return { allocated: false, amountCents: 0, message: "Already settled", settlement };
  }
  // Live refresh so C is current before Scenario B / post-PFI allocate.
  const orgRow = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: { dealerOrganizationId: true },
  });
  if (!orgRow?.dealerOrganizationId) {
    return { allocated: false, amountCents: 0, message: "Order not found", settlement };
  }
  const credit = await getVerifiedPartnerCredit(orgRow.dealerOrganizationId, { refresh: true });
  const available = credit?.availableCents ?? 0;
  const allocAmount = Math.min(available, need);
  if (allocAmount <= 0) {
    return {
      allocated: false,
      amountCents: 0,
      message: "No eligible customer credit to allocate",
      settlement: await settlementForOrder(orderId),
    };
  }
  if (settlement.receiptedCents + settlement.allocatedCreditCents + allocAmount < v) {
    return {
      allocated: false,
      amountCents: 0,
      message: "Credit alone does not fully fund this order",
      settlement: await settlementForOrder(orderId),
    };
  }
  const result = await allocateCreditToOrder({
    orderId,
    amountCents: allocAmount,
    idempotencyKey: `alloc:evaluate:${orderId}:${allocAmount}`,
  });
  if (result.ok && result.settlement?.financiallyEligibleForBooking) {
    // Credit alone funded V — advance payment stage so booking can resume.
    const order = await prisma.dealerOrder.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    if (order?.status === "AWAITING_PAYMENT" || order?.status === "PFI_ISSUED") {
      await prisma.dealerOrder
        .update({
          where: { id: orderId },
          data: { status: "PAYMENT_CONFIRMED" },
        })
        .catch(() => undefined);
    }
  }
  return {
    allocated: result.ok,
    amountCents: result.ok ? allocAmount : 0,
    message: result.message,
    settlement: result.settlement ?? (await settlementForOrder(orderId)),
  };
}

/** Mark snapshots stale without deleting (for UI). */
export async function markSnapshotsStale(dealerOrganizationId?: string) {
  const where: Prisma.CreditVerificationSnapshotWhereInput = dealerOrganizationId
    ? { dealerOrganizationId }
    : {};
  await prisma.creditVerificationSnapshot.updateMany({
    where: { ...where, status: "VERIFIED" },
    data: { status: "STALE" },
  });
}
