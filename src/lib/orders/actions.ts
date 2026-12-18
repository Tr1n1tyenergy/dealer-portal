"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/orders/money";
import { requireDealer, requireDepot, requireInternal } from "@/lib/session";
import { canOperateDepot } from "@/lib/access";
import { applyInternalOrderAction } from "@/lib/orders/internal-order-actions";
import {
  applyDepotAction,
  lookUpMpesaCode,
  releaseTruckToStation,
  submitDealerOrder,
  submitPayment,
} from "@/lib/orders/service";
import { ignoreStaleTransition, InvalidOrderTransition, StaleOrderTransition } from "@/lib/orders/state-machine";
import {
  isDepotAction,
  freeText,
  OrderInputError,
  parseDeliveryDate,
  parseLitres,
  parseOrderLines,
} from "@/lib/orders/order-input";
import { parseDriverRecordIds } from "@/lib/orders/transport";
import { DEALER_ORDERING_UNAVAILABLE, dealerCommercialOrdersBlockedReason } from "@/lib/security/launch-mode";
import { notifyOrderChanged } from "@/lib/orders/live";
import { submitAmendmentProcess } from "@/lib/orders/amendment";
import { canUser } from "@/lib/permissions";

/** What the dealer forms get back: a message to show, or null when the action went through. */
export type ActionResult = { error: string } | null;

export async function submitOrderAmendmentAction(input: {
  orderId: string;
  expectedVersion: number;
  reason: string;
  lines: Array<{ product: "PMS" | "AGO"; quantityLitres: number }>;
  driverRecordIds: number[];
  warehouseKey?: string | null;
}): Promise<{ ok: true; processId: string } | { ok: false; error: string }> {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "act")) {
    return { ok: false, error: "You do not have permission to amend orders." };
  }
  try {
    const process = await submitAmendmentProcess({
      ...input,
      actorId: session.user.id,
    });
    // Do not revalidate/live-refresh here — the processing modal is open; refreshing
    // mid-run (or during a Turbopack restart) tears down the page. Success/close reloads.
    return { ok: true, processId: process.id };
  } catch (error) {
    if (error instanceof OrderInputError) return { ok: false, error: error.message };
    const message = error instanceof Error ? error.message : "Amendment could not be started.";
    return { ok: false, error: message };
  }
}

function liveRefresh(orderId: string) {
  after(() => notifyOrderChanged(orderId));
}

function submissionKey(value: FormDataEntryValue | null) {
  const key = String(value || "");
  return /^[A-Za-z0-9-]{16,64}$/.test(key) ? key : null;
}


export async function placeOrderAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await requireDealer();
  const blocked = dealerCommercialOrdersBlockedReason();
  if (blocked) {
    console.warn(`[orders] dealer order refused: ${blocked}`);
    return { error: DEALER_ORDERING_UNAVAILABLE };
  }
  const lines = parseOrderLines({ pms: formData.get("pms"), ago: formData.get("ago") });
  if (!lines.ok) return { error: lines.message };
  const deliveryDate = parseDeliveryDate(formData.get("requestedDeliveryDate"));
  if (!deliveryDate.ok) return { error: deliveryDate.message };

  let order: { id: string };
  try {
    order = await submitDealerOrder({
      actorId: session.user.id,
      dealerOrganizationId: session.user.dealerOrganizationId!,
      stationId: String(formData.get("stationId") || ""),
      requestedDeliveryDate: deliveryDate.value,
      dealerReference: freeText(formData.get("dealerReference")) ?? null,
      notes: freeText(formData.get("notes")) ?? null,
      lines: lines.value,
      driverRecordIds: parseDriverRecordIds(formData.get("driverRecordIds")),
      submissionKey: submissionKey(formData.get("submissionKey")),
    });
  } catch (error) {
    if (error instanceof OrderInputError) return { error: error.message };
    throw error;
  }
  revalidatePath("/dealer/dashboard");
  revalidatePath("/dealer/orders");
  revalidatePath(`/dealer/orders/${order.id}`);
  liveRefresh(order.id);
  redirect(`/dealer/orders/${order.id}`);
}

const PAYMENT_METHODS = ["MANUAL", "MPESA_CODE", "MPESA_PROMPT"] as const;

export async function paymentAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await requireDealer();
  const orderId = String(formData.get("orderId") || "");
  const method = PAYMENT_METHODS.find((m) => m === formData.get("method")) ?? "MANUAL";
  let paymentId: string;
  try {
    ({ paymentId } = await submitPayment({
      orderId,
      actorId: session.user.id,
      dealerOrganizationId: session.user.dealerOrganizationId!,
      method,
      amount: String(formData.get("amount") || ""),
      bankReference: freeText(formData.get("bankReference")),
      bankAccountNumber: freeText(formData.get("bankAccountNumber")),
      mpesaCode: freeText(formData.get("mpesaCode")),
      note: freeText(formData.get("note")),
    }));
  } catch (error) {
    if (error instanceof OrderInputError) return { error: error.message };
    if (error instanceof InvalidOrderTransition || error instanceof StaleOrderTransition) {
      return { error: "This order can't take a payment right now. Refresh the page." };
    }
    throw error;
  }
  revalidatePath(`/dealer/orders/${orderId}`);
  revalidatePath("/dealer/dashboard");
  liveRefresh(orderId);
  // Lifecycle emails (all internal + dealer) are queued from submitPayment's outbox emit.
  void paymentId;
  return null;
}

/** "Check code" in the Pay PFI popup: finds the dealer's M-PESA payment in Odoo (read only). */
export async function checkMpesaCodeAction(code: string) {
  await requireDealer();
  try {
    return await lookUpMpesaCode(String(code ?? ""));
  } catch {
    return { ok: false as const, error: "We couldn't check this code right now. Try again shortly." };
  }
}

export async function internalOrderAction(formData: FormData) {
  const session = await requireInternal();
  const outcome = await applyInternalOrderAction(session.user, formData);
  const orderId = String(formData.get("orderId") || "");
  const action = String(formData.get("action") || "");
  revalidatePath("/intelligence/retail/orders");
  revalidatePath(`/intelligence/retail/orders/${orderId}`);
  revalidatePath(`/intelligence/retail/orders/${orderId}/payment`);
  if (orderId) liveRefresh(orderId);
  const back = `/intelligence/retail/orders/${orderId}`;
  if (outcome === "invalid") {
    const paymentId = String(formData.get("paymentId") || "");
    redirect(`${back}/payment?payment=${encodeURIComponent(paymentId)}&error=1`);
  }
  if (
    outcome === "done" &&
    (action === "confirm-payment" || action === "reject-payment") &&
    String(formData.get("returnTo") || "") === back
  ) {
    if (action === "reject-payment") redirect(back);
    const paymentId = String(formData.get("paymentId") || "");
    const payment = paymentId
      ? await prisma.paymentRecord.findUnique({
          where: { id: paymentId },
          select: { amount: true, status: true, odooState: true, odooPaymentId: true },
        })
      : null;
    const order = await prisma.dealerOrder.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    const mode = payment?.status === "CONFIRMED" && payment.odooState === "posted" ? "odoo" : "portal";
    const query = new URLSearchParams({ paymentConfirmed: mode });
    if (payment?.amount) query.set("amount", formatKes(payment.amount));
    if (mode === "odoo" && payment?.odooPaymentId) query.set("odoo", String(payment.odooPaymentId));
    if (order?.status === "DEPOT_DOCS_RECEIVED") query.set("booked", "1");
    redirect(`${back}?${query.toString()}`);
  }
}

export async function depotOrderAction(formData: FormData) {
  const session = await requireDepot();
  if (!canOperateDepot(session.user.role)) throw new Error("Depot action is not permitted.");
  const orderId = String(formData.get("orderId") || "");
  const action = formData.get("action");
  const refresh = () => {
    revalidatePath("/depot/dashboard");
    revalidatePath(`/depot/orders/${orderId}`);
    if (orderId) liveRefresh(orderId);
  };
  // A crafted or stale request changes nothing and refreshes the board, rather than an error page.
  if (!isDepotAction(action)) return refresh();
  const loadedPms = parseLitres(formData.get("loadedPmsLitres"));
  const loadedAgo = parseLitres(formData.get("loadedAgoLitres"));
  if (!loadedPms.ok || !loadedAgo.ok) return refresh();
  try {
    await ignoreStaleTransition(() => applyDepotAction(orderId, session.user, action, {
    truckRegistration: freeText(formData.get("truckRegistration")),
    driverName: freeText(formData.get("driverName")),
    transporter: freeText(formData.get("transporter")),
    loadedPmsLitres: loadedPms.value || undefined,
    loadedAgoLitres: loadedAgo.value || undefined,
    loadingReference: freeText(formData.get("loadingReference")),
    sealNumbers: freeText(formData.get("sealNumbers")),
    deliveryNoteRef: freeText(formData.get("deliveryNoteRef")),
    }));
  } catch (error) {
    // Another depot's order, or a second click from a stale tab: nothing to do but show the current board.
    if (error instanceof OrderInputError || error instanceof InvalidOrderTransition) return refresh();
    throw error;
  }
  refresh();
}

/** Depot: save KPC Vol @20 draft and optional Bill of Lading (no Odoo writes). */
export async function saveKpcDeliveryDraftAction(formData: FormData) {
  const session = await requireDepot();
  if (!canOperateDepot(session.user.role)) throw new Error("Depot action is not permitted.");
  const orderId = String(formData.get("orderId") || "");
  const refresh = () => {
    revalidatePath(`/depot/orders/${orderId}`);
    if (orderId) liveRefresh(orderId);
  };
  if (!orderId) return refresh();
  const { saveKpcDeliveryDraft } = await import("@/lib/orders/kpc-delivery");
  const linesRaw = String(formData.get("linesJson") || "[]");
  let lines: Array<{ product: "PMS" | "AGO"; orderedLitres: number; volAt20: string }> = [];
  try {
    lines = JSON.parse(linesRaw) as typeof lines;
  } catch {
    return refresh();
  }
  const file = formData.get("bol");
  let bol: { bytes: Buffer; fileName: string; contentType: string } | null = null;
  if (file && typeof file !== "string" && "arrayBuffer" in file && file.size > 0) {
    const bytes = Buffer.from(await file.arrayBuffer());
    bol = { bytes, fileName: file.name || "bill-of-lading.pdf", contentType: file.type || "application/octet-stream" };
  }
  try {
    await saveKpcDeliveryDraft({
      orderId,
      actor: session.user,
      lines,
      bol,
      clearBol: String(formData.get("clearBol") || "") === "1",
    });
  } catch (error) {
    if (error instanceof OrderInputError) throw new Error(error.message);
    throw error;
  }
  refresh();
}

/** Depot: confirm KPC submission and start durable Odoo delivery processing. */
export async function submitKpcDeliveryAction(formData: FormData) {
  const session = await requireDepot();
  if (!canOperateDepot(session.user.role)) throw new Error("Depot action is not permitted.");
  const orderId = String(formData.get("orderId") || "");
  const refresh = () => {
    revalidatePath(`/depot/orders/${orderId}`);
    revalidatePath(`/intelligence/retail/orders/${orderId}`);
    revalidatePath(`/dealer/orders/${orderId}`);
    if (orderId) liveRefresh(orderId);
  };
  if (!orderId) return refresh();
  const { submitKpcDelivery } = await import("@/lib/orders/kpc-delivery");
  const linesRaw = String(formData.get("linesJson") || "[]");
  let lines: Array<{ product: "PMS" | "AGO"; orderedLitres: number; volAt20: string }> = [];
  try {
    lines = JSON.parse(linesRaw) as typeof lines;
  } catch {
    return refresh();
  }
  try {
    await submitKpcDelivery({ orderId, actor: session.user, lines });
  } catch (error) {
    if (error instanceof OrderInputError) throw new Error(error.message);
    throw error;
  }
  refresh();
}

/** Depot: acknowledge the success popup so it does not reappear. */
export async function ackKpcDeliverySuccessAction(formData: FormData) {
  const session = await requireDepot();
  const orderId = String(formData.get("orderId") || "");
  const { ackDeliveryProcessSuccess } = await import("@/lib/orders/kpc-delivery");
  if (orderId) {
    await ackDeliveryProcessSuccess({ orderId, actor: session.user }).catch(() => null);
    revalidatePath(`/depot/orders/${orderId}`);
  }
}

/** Confirm release of one truck (or whole order when no transports). Does not call Odoo stock ops. */
export async function releaseTruckAction(formData: FormData) {
  const session = await requireDepot();
  if (!canOperateDepot(session.user.role)) throw new Error("Depot action is not permitted.");
  const orderId = String(formData.get("orderId") || "");
  const transportId = freeText(formData.get("transportId")) || null;
  const refresh = () => {
    revalidatePath("/depot/dashboard");
    revalidatePath("/depot/orders");
    revalidatePath(`/depot/orders/${orderId}`);
    revalidatePath("/intelligence/retail/orders");
    revalidatePath(`/intelligence/retail/orders/${orderId}`);
    revalidatePath(`/dealer/orders/${orderId}`);
    if (orderId) liveRefresh(orderId);
  };
  if (!orderId) return refresh();
  try {
    await ignoreStaleTransition(() => releaseTruckToStation(orderId, session.user, transportId));
  } catch (error) {
    if (error instanceof OrderInputError || error instanceof InvalidOrderTransition) return refresh();
    throw error;
  }
  refresh();
}
