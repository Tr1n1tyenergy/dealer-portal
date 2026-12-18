import { getOdooClient } from "@/lib/integrations/odoo/client";
import { putStoredFile, getStoredFile, deleteStoredFile } from "@/lib/files/stored-files";
import { prisma } from "@/lib/prisma";
import { canActOnDepotOrder } from "@/lib/access";
import { OrderInputError } from "@/lib/orders/order-input";
import { applyDepotAction } from "@/lib/orders/service";
import { emitOrderLifecycleEvent, buildLifecyclePayload, lifecycleOrderInclude } from "@/lib/orders/lifecycle-notify";
import { queueOdooNote } from "./odoo-notes";

export type KpcLineDraft = {
  product: "PMS" | "AGO";
  orderedLitres: number;
  volAt20: string;
};

export type DeliveryProcessStage =
  | "QUEUED"
  | "UPDATE_ODOO"
  | "HOD_APPROVAL"
  | "VALIDATE"
  | "INVOICE_ETIMS"
  | "PUBLISH"
  | "DONE"
  | "FAILED";

const MAX_BOL_BYTES = 10 * 1024 * 1024;
const ALLOWED_BOL = new Set(["application/pdf", "image/jpeg", "image/png"]);

function schedule(run: () => Promise<void>) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { after } = require("next/server") as typeof import("next/server");
    after(() => {
      void run();
    });
  } catch {
    void run();
  }
}

function parseLines(raw: string): KpcLineDraft[] {
  try {
    const parsed = JSON.parse(raw) as KpcLineDraft[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function validateLines(lines: KpcLineDraft[]) {
  if (!lines.length) throw new OrderInputError("Enter Vol @20 for each product on this order.");
  for (const line of lines) {
    if (!line.product || (line.product !== "PMS" && line.product !== "AGO")) {
      throw new OrderInputError("Each line must be PMS or AGO.");
    }
    const vol = Number(String(line.volAt20).replace(/,/g, "").trim());
    if (!Number.isFinite(vol) || vol <= 0) {
      throw new OrderInputError(`Vol @20 for ${line.product} must be a positive number.`);
    }
  }
}

export async function getKpcDeliveryState(orderId: string) {
  const [draft, process] = await Promise.all([
    prisma.orderKpcDeliveryDraft.findUnique({ where: { orderId } }),
    prisma.orderDeliveryProcess.findFirst({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return { draft, process };
}

export async function saveKpcDeliveryDraft(params: {
  orderId: string;
  actor: { id: string; role: string; depotId: string | null };
  lines: KpcLineDraft[];
  bol?: { bytes: Buffer; fileName: string; contentType: string } | null;
  clearBol?: boolean;
}) {
  const order = await prisma.dealerOrder.findUnique({ where: { id: params.orderId } });
  if (!order || !canActOnDepotOrder(params.actor, order.depotId)) {
    throw new OrderInputError("Order not found.");
  }
  if (order.status !== "DEPOT_DOCS_RECEIVED" && order.status !== "ORDER_BOOKED") {
    throw new OrderInputError("KPC delivery details can only be edited while the order awaits depot processing.");
  }
  const existingProcess = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId: params.orderId, status: { in: ["QUEUED", "RUNNING", "COMPLETED"] } },
  });
  if (existingProcess) {
    throw new OrderInputError("Delivery processing has already started for this order.");
  }

  // Clearing BOL alone should work even if Vol @20 is still incomplete.
  if (!params.clearBol) validateLines(params.lines);

  let bolStoragePath: string | null | undefined;
  let bolFileName: string | null | undefined;
  let bolByteSize: number | null | undefined;

  if (params.clearBol) {
    bolStoragePath = null;
    bolFileName = null;
    bolByteSize = null;
  } else if (params.bol) {
    if (params.bol.bytes.length > MAX_BOL_BYTES) {
      throw new OrderInputError("Bill of Lading must be 10 MB or smaller.");
    }
    const type = params.bol.contentType.toLowerCase();
    const name = params.bol.fileName.toLowerCase();
    const okType =
      ALLOWED_BOL.has(type) || name.endsWith(".pdf") || name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png");
    if (!okType) throw new OrderInputError("Bill of Lading must be a PDF, JPG, or PNG file.");
    const key = `order-doc/${params.orderId}/bill-of-lading-draft`;
    await deleteStoredFile(key).catch(() => undefined);
    await putStoredFile(key, params.bol.bytes);
    bolStoragePath = key;
    bolFileName = params.bol.fileName.slice(0, 200);
    bolByteSize = params.bol.bytes.length;
  }

  const data = {
    linesJson: JSON.stringify(params.lines),
    updatedById: params.actor.id,
    ...(bolStoragePath !== undefined
      ? { bolStoragePath, bolFileName, bolByteSize }
      : {}),
  };

  return prisma.orderKpcDeliveryDraft.upsert({
    where: { orderId: params.orderId },
    create: { orderId: params.orderId, ...data },
    update: data,
  });
}

export async function submitKpcDelivery(params: {
  orderId: string;
  actor: { id: string; role: string; depotId: string | null };
  lines: KpcLineDraft[];
}) {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: params.orderId },
    include: { documents: true },
  });
  if (!order || !canActOnDepotOrder(params.actor, order.depotId)) {
    throw new OrderInputError("Order not found.");
  }
  if (order.status !== "DEPOT_DOCS_RECEIVED" && order.status !== "ORDER_BOOKED") {
    throw new OrderInputError("This order is not awaiting KPC delivery details.");
  }
  if (order.etimsInvoiceNumber) {
    throw new OrderInputError("This order was already invoiced under the previous workflow.");
  }

  validateLines(params.lines);

  const draft = await prisma.orderKpcDeliveryDraft.findUnique({ where: { orderId: params.orderId } });
  // BOL is optional — Vol @20 alone is enough to process delivery and generate documents.

  // Persist final draft lines (create draft if depot only entered volumes without saving first).
  const draftRow = draft
    ? await prisma.orderKpcDeliveryDraft.update({
        where: { orderId: params.orderId },
        data: { linesJson: JSON.stringify(params.lines), updatedById: params.actor.id },
      })
    : await prisma.orderKpcDeliveryDraft.create({
        data: {
          orderId: params.orderId,
          linesJson: JSON.stringify(params.lines),
          updatedById: params.actor.id,
        },
      });

  const existing = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId: params.orderId, status: { in: ["QUEUED", "RUNNING", "COMPLETED"] } },
  });
  if (existing) {
    return existing;
  }

  const bolKey = draftRow.bolStoragePath || "no-bol";
  const idempotencyKey = `kpc:${params.orderId}:${bolKey}:${params.lines.map((l) => `${l.product}:${l.volAt20}`).join("|")}`;
  const submissionJson = JSON.stringify({
    lines: params.lines,
    bolFileName: draftRow.bolFileName,
    bolStoragePath: draftRow.bolStoragePath,
    bolByteSize: draftRow.bolByteSize,
  });

  // Same BOL + litres as a prior FAILED run → reset and retry instead of unique-key collision.
  const failedSame = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId: params.orderId, status: "FAILED", idempotencyKey },
    orderBy: { createdAt: "desc" },
  });
  if (failedSame) {
    const process = await prisma.orderDeliveryProcess.update({
      where: { id: failedSame.id },
      data: {
        status: "QUEUED",
        stage: "QUEUED",
        stageJson: "{}",
        lastError: null,
        submissionJson,
        submittedById: params.actor.id,
        submittedAt: new Date(),
        odooPickingId: order.odooPickingId,
        completedAt: null,
        successAckedAt: null,
      },
    });
    // Await the worker in this request (depot page maxDuration=300). after() alone was
    // getting killed mid-Odoo RPC and leaving status stuck on RUNNING / UPDATE_ODOO.
    await runDeliveryProcess(process.id);
    return prisma.orderDeliveryProcess.findUniqueOrThrow({ where: { id: process.id } });
  }

  const process = await prisma.orderDeliveryProcess.create({
    data: {
      orderId: params.orderId,
      idempotencyKey,
      status: "QUEUED",
      stage: "QUEUED",
      submissionJson,
      submittedById: params.actor.id,
      submittedAt: new Date(),
      odooPickingId: order.odooPickingId,
    },
  });

  try {
    const full = await prisma.dealerOrder.findUniqueOrThrow({
      where: { id: params.orderId },
      include: lifecycleOrderInclude,
    });
    await emitOrderLifecycleEvent(prisma, {
      orderId: params.orderId,
      type: "DEPOT_DOCS_RECEIVED",
      idempotencyKey: `kpc.submitted:${process.id}`,
      source: "submitKpcDelivery",
      payload: buildLifecyclePayload({
        order: full,
        to: full.status,
        note: "Depot submitted KPC Vol @20 (Bill of Lading optional)",
      }),
    });
  } catch {
    /* non-blocking */
  }

  await runDeliveryProcess(process.id);
  return prisma.orderDeliveryProcess.findUniqueOrThrow({ where: { id: process.id } });
}

async function setStage(
  processId: string,
  stage: DeliveryProcessStage,
  patch: Record<string, unknown> = {},
  extra: { status?: string; error?: string | null; bumpAttempt?: boolean } = {}
) {
  const current = await prisma.orderDeliveryProcess.findUniqueOrThrow({ where: { id: processId } });
  let stageJson: Record<string, unknown> = {};
  try {
    stageJson = JSON.parse(current.stageJson) as Record<string, unknown>;
  } catch {
    stageJson = {};
  }
  stageJson[stage] = { at: new Date().toISOString(), ...patch };
  await prisma.orderDeliveryProcess.update({
    where: { id: processId },
    data: {
      stage,
      stageJson: JSON.stringify(stageJson),
      status: extra.status ?? "RUNNING",
      lastError: extra.error === undefined ? current.lastError : extra.error,
      ...(extra.bumpAttempt ? { attempts: { increment: 1 } } : {}),
    },
  });
  try {
    const { notifyOrderChanged } = await import("@/lib/orders/live");
    await notifyOrderChanged(current.orderId);
  } catch {
    /* best-effort */
  }
}

/** Lean status for depot UI polling (avoids full RSC refresh every tick). */
export async function getDeliveryProcessStatus(orderId: string) {
  const process = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      stage: true,
      lastError: true,
      completedAt: true,
      successAckedAt: true,
      etimsInvoiceNumber: true,
    },
  });
  if (!process) return null;
  return {
    id: process.id,
    status: process.status,
    stage: process.stage,
    lastError: process.lastError,
    completedAt: process.completedAt?.toISOString() ?? null,
    successAckedAt: process.successAckedAt?.toISOString() ?? null,
    etimsInvoiceNumber: process.etimsInvoiceNumber,
  };
}

export async function runDeliveryProcess(processId: string): Promise<void> {
  const process = await prisma.orderDeliveryProcess.findUnique({ where: { id: processId } });
  if (!process) return;
  if (process.status === "COMPLETED") return;

  // Claim QUEUED/FAILED only. RUNNING may be resumed if the worker died (stale > 45s).
  const staleBefore = new Date(Date.now() - 45_000);
  const claimed = await prisma.orderDeliveryProcess.updateMany({
    where: {
      id: processId,
      OR: [
        { status: { in: ["QUEUED", "FAILED"] } },
        { status: "RUNNING", updatedAt: { lt: staleBefore } },
      ],
    },
    data: { status: "RUNNING" },
  });
  if (claimed.count !== 1) return;

  const order = await prisma.dealerOrder.findUnique({ where: { id: process.orderId } });
  if (!order?.odooQuotationId) {
    await setStage(processId, "FAILED", {}, { status: "FAILED", error: "Order has no Odoo quotation id.", bumpAttempt: true });
    return;
  }

  let submission: {
    lines: KpcLineDraft[];
    bolFileName: string | null;
    bolStoragePath: string | null;
  };
  try {
    submission = JSON.parse(process.submissionJson) as typeof submission;
  } catch {
    await setStage(processId, "FAILED", {}, { status: "FAILED", error: "Invalid submission snapshot.", bumpAttempt: true });
    return;
  }

  const odoo = getOdooClient();
  if (odoo.mode !== "live") {
    await setStage(processId, "FAILED", {}, { status: "FAILED", error: "Odoo live mode is required for KPC delivery processing.", bumpAttempt: true });
    return;
  }

  try {
    // Drop prior FAILED crumbs so the activity timeline / UI don't stay on a stale error stage.
    await prisma.orderDeliveryProcess.update({
      where: { id: processId },
      data: {
        lastError: null,
        stageJson: JSON.stringify({}),
        attempts: { increment: 1 },
      },
    });

    // Stamp first visible stage immediately so the depot button leaves "Submitting…" before Odoo RPC.
    const hasBol = Boolean(submission.bolStoragePath && submission.bolFileName);
    await setStage(processId, "UPDATE_ODOO", {
      note: hasBol
        ? "Writing Is Depot, Vol @20 / Shipped Out V20 and Bill of Lading"
        : "Writing Is Depot and Vol @20 / Shipped Out V20 (no Bill of Lading)",
    });

    let billOfLading: { fileName: string; bytes: Buffer } | null = null;
    if (hasBol && submission.bolStoragePath && submission.bolFileName) {
      const bolBytes = await getStoredFile(submission.bolStoragePath, globalThis.process.cwd());
      if (!bolBytes?.length) throw new Error("Bill of Lading file is missing from storage.");
      billOfLading = { fileName: submission.bolFileName, bytes: bolBytes };
    }

    const pickingRaw = process.odooPickingId ?? order.odooPickingId;
    const pickingId = pickingRaw == null ? null : Number(pickingRaw);

    const result = await odoo.processKpcDelivery({
      saleOrderId: Number(order.odooQuotationId),
      pickingId: pickingId != null && Number.isFinite(pickingId) ? pickingId : null,
      lines: submission.lines.map((l) => ({
        product: l.product,
        volAt20: Number(String(l.volAt20).replace(/,/g, "")),
      })),
      billOfLading,
      onProgress: async (stage) => {
        const notes: Record<string, Record<string, unknown>> = {
          UPDATE_ODOO: {
            note: hasBol
              ? "Writing Is Depot, Vol @20 / Shipped Out V20 and Bill of Lading"
              : "Writing Is Depot and Vol @20 / Shipped Out V20 (no Bill of Lading)",
          },
          HOD_APPROVAL: { note: "Sales HOD approving…" },
          VALIDATE: { note: "Validating delivery…" },
          INVOICE_ETIMS: { note: "Generating invoice & sending to KRA eTIMS…" },
          PUBLISH: { note: "Distributing final documents…" },
        };
        await setStage(processId, stage, notes[stage] ?? {});
      },
    });

    await setStage(processId, "INVOICE_ETIMS", {
      note: result.etimsInvoiceNumber ? "eTIMS confirmed" : "Awaiting eTIMS",
      invoice: result.invoiceNumber,
      etims: result.etimsInvoiceNumber,
    });
    await setStage(processId, "PUBLISH", { note: "Documents published" });
    const saveDoc = async (doc: { kind: string; fileName: string; bytes: Buffer }) => {
      const existing = await prisma.orderDocument.findFirst({ where: { orderId: order.id, kind: doc.kind } });
      if (existing) return;
      const key = `order-doc/${order.id}/${doc.kind}`;
      try {
        await putStoredFile(key, doc.bytes);
      } catch {
        /* key may already exist from a partial prior run */
      }
      try {
        await prisma.orderDocument.create({
          data: {
            orderId: order.id,
            kind: doc.kind,
            fileName: doc.fileName.replace(/[^\w.\-]+/g, "_"),
            storagePath: key,
          },
        });
      } catch {
        /* parallel retry may have inserted the same kind */
      }
    };
    for (const doc of result.documents) {
      await saveDoc(doc);
    }

    // Gate pass is printed only after validate. If eTIMS recovery / a partial run skipped
    // PUBLISH, still pull it before we mark the process complete.
    const publishedPickingId = result.pickingId ?? pickingId;
    const hasGate = await prisma.orderDocument.findFirst({
      where: { orderId: order.id, kind: "gate-pass" },
      select: { id: true },
    });
    if (!hasGate && publishedPickingId != null) {
      try {
        const gateDoc = await odoo.fetchGatePassPdf(
          publishedPickingId,
          order.odooQuotationNumber || String(order.odooQuotationId)
        );
        if (gateDoc) await saveDoc(gateDoc);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Delivery was processed but the gate pass PDF could not be saved. ${message}`);
      }
    }

    await prisma.dealerOrder.update({
      where: { id: order.id },
      data: {
        odooPickingId: result.pickingId ?? order.odooPickingId,
        odooInvoiceId: result.invoiceId ?? order.odooInvoiceId,
        odooInvoiceNumber: result.invoiceNumber ?? order.odooInvoiceNumber,
        etimsInvoiceNumber: result.etimsInvoiceNumber ?? order.etimsInvoiceNumber,
        etimsReceiptNumber: result.etimsReceiptNumber ?? order.etimsReceiptNumber,
        fulfillmentError: result.documentError,
      },
    });

    // Odoo has validated the delivery (and maybe issued the KRA invoice): note it in the depot person's name.
    const depotPerson = process.submittedById;
    await queueOdooNote({
      orderId: order.id,
      model: "stock.picking",
      resId: result.pickingId ?? pickingId,
      actorId: depotPerson,
      text: (name) => `KPC loading details submitted in the depot portal by ${name}; delivery validated in Odoo (${order.reference}).`,
      dedupeKey: `kpc-validated:${processId}`,
    });
    if (result.etimsInvoiceNumber) {
      await queueOdooNote({
        orderId: order.id,
        model: "account.move",
        resId: result.invoiceId,
        actorId: depotPerson,
        text: (name) => `KRA invoice ${result.etimsInvoiceNumber} issued from the depot portal by ${name} (${order.reference}).`,
        dedupeKey: `kra-invoice:${processId}`,
      });
    }

    if (!result.etimsInvoiceNumber) {
      throw new Error(result.documentError || "KRA has not returned an eTIMS invoice number yet.");
    }

    const gateMissing = !(await prisma.orderDocument.findFirst({
      where: { orderId: order.id, kind: "gate-pass" },
      select: { id: true },
    }));
    if (gateMissing) {
      throw new Error("Delivery was processed but the gate pass was not attached to the order.");
    }

    // Transition to LOADING (physical loading stage — truck release becomes available)
    const current = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
    if (current.status === "DEPOT_DOCS_RECEIVED" || current.status === "RELEASED_TO_DEPOT") {
      const actorId = process.submittedById ?? current.createdById;
      try {
        await applyDepotAction(
          order.id,
          // SUPER_ADMIN passes depot ACL for the automated post-KPC transition.
          { id: actorId, role: "SUPER_ADMIN", depotId: current.depotId },
          current.status === "RELEASED_TO_DEPOT" ? "accept" : "receive-docs",
          {}
        );
      } catch (error) {
        const again = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
        if (again.status !== "LOADING" && again.status !== "LOADED" && again.status !== "IN_TRANSIT") {
          throw error;
        }
        /* Concurrent retry already advanced the order — treat as success. */
      }
    } else if (
      current.status !== "LOADING" &&
      current.status !== "LOADED" &&
      current.status !== "IN_TRANSIT"
    ) {
      throw new Error(`Cannot complete KPC processing from status ${current.status}.`);
    }

    const latest = await prisma.orderDeliveryProcess.findUniqueOrThrow({ where: { id: processId } });
    let doneJson: Record<string, unknown> = {};
    try {
      doneJson = JSON.parse(latest.stageJson || "{}") as Record<string, unknown>;
    } catch {
      doneJson = {};
    }
    doneJson.DONE = { at: new Date().toISOString() };
    await prisma.orderDeliveryProcess.update({
      where: { id: processId },
      data: {
        status: "COMPLETED",
        stage: "DONE",
        completedAt: new Date(),
        lastError: null,
        odooInvoiceId: result.invoiceId,
        odooInvoiceNumber: result.invoiceNumber,
        etimsInvoiceNumber: result.etimsInvoiceNumber,
        etimsReceiptNumber: result.etimsReceiptNumber,
        odooPickingId: result.pickingId,
        stageJson: JSON.stringify(doneJson),
      },
    });

    try {
      const full = await prisma.dealerOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: lifecycleOrderInclude,
      });
      await emitOrderLifecycleEvent(prisma, {
        orderId: order.id,
        type: "LOADING",
        idempotencyKey: `kpc.completed:${processId}`,
        source: "runDeliveryProcess",
        payload: buildLifecyclePayload({
          order: full,
          to: "LOADING",
          note: "Delivery processed successfully — eTIMS invoice published",
        }),
      });
      const { notifyOrderChanged } = await import("@/lib/orders/live");
      await notifyOrderChanged(order.id);
    } catch {
      /* best-effort */
    }

    const { settleDeliveredOrderReceipts } = await import("@/lib/orders/invoice-settlement");
    try {
      await settleDeliveredOrderReceipts(order.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Delivery documents were issued, but the receipt was not applied to the invoice. ${message}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await setStage(
      processId,
      "FAILED",
      { error: message.slice(0, 400) },
      { status: "FAILED", error: message.slice(0, 500), bumpAttempt: true }
    );
  }
}

export async function ackDeliveryProcessSuccess(params: {
  orderId: string;
  actor: { id: string; role: string; depotId: string | null };
}) {
  const order = await prisma.dealerOrder.findUnique({ where: { id: params.orderId } });
  if (!order || !canActOnDepotOrder(params.actor, order.depotId)) {
    throw new OrderInputError("Order not found.");
  }
  const process = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId: params.orderId, status: "COMPLETED", successAckedAt: null },
    orderBy: { completedAt: "desc" },
  });
  if (!process) return null;
  return prisma.orderDeliveryProcess.update({
    where: { id: process.id },
    data: { successAckedAt: new Date() },
  });
}

export async function resumeDeliveryProcess(processId: string) {
  schedule(() => runDeliveryProcess(processId));
}

export { parseLines as parseKpcLines };
