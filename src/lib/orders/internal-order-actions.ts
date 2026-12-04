import { after } from "next/server";
import { canUser, type StaffUser } from "@/lib/permissions";
import { logActivity } from "@/lib/activity";
import { prisma } from "@/lib/prisma";
import { parseReceiptEdits } from "@/lib/orders/receipt-preview";
import { continuePaidOrder, generatePfi, retryPaymentOdoo, reviewPayment, syncQuotation } from "@/lib/orders/service";
import { ignoreStaleTransition } from "@/lib/orders/state-machine";
import { paymentTotals } from "@/lib/orders/payments";

/** After reviewing a payment, staff go back to that order. Only that order's page is accepted. */
export function reviewReturnPath(value: FormDataEntryValue | null, orderId: string): string | null {
  const wanted = `/intelligence/retail/orders/${orderId}`;
  return typeof value === "string" && orderId !== "" && value === wanted ? wanted : null;
}

export type StaffActionOutcome = "done" | "refused" | "odoo-failed" | "stale" | "invalid";

/** Only a review that went through sends staff back to the order; on an Odoo failure they stay and see why. */
export function returnPathAfterReview(outcome: StaffActionOutcome, value: FormDataEntryValue | null, orderId: string): string | null {
  return outcome === "done" ? reviewReturnPath(value, orderId) : null;
}

const BOOKING_RESUME = new Set([
  "PAYMENT_CONFIRMED",
  "ORDER_BOOKED",
  "WAITING_KRA_INVOICE",
  "KRA_INVOICE_RECEIVED",
]);

/**
 * Continue book → KRA → depot docs when payment is clear; safe mid-path.
 * Confirm & Receipt awaits this so the button stays on “Receipting…” until docs are ready.
 */
export async function resumeBookingIfNeeded(orderId: string, actorId: string, options?: { force?: boolean }) {
  try {
    const paid = await prisma.dealerOrder.findUnique({
      where: { id: orderId },
      include: { proforma: true, payments: true },
    });
    if (!paid || !BOOKING_RESUME.has(paid.status)) return;
    const totals = paymentTotals(paid.proforma?.amount ?? paid.amountDue, paid.payments);
    if (totals.balanceCents !== 0) return;
    await continuePaidOrder(orderId, actorId, undefined, { force: options?.force });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.dealerOrder
      .update({ where: { id: orderId }, data: { fulfillmentError: message.slice(0, 500) } })
      .catch(() => undefined);
  }
}

/** Background resume when staff open a mid-path order (safety net only). */
export function scheduleBookingResume(orderId: string, actorId: string) {
  try {
    after(() => resumeBookingIfNeeded(orderId, actorId));
  } catch {
    void resumeBookingIfNeeded(orderId, actorId);
  }
}

/**
 * Staff actions on a dealer order. Plain module, not "use server": the caller must pass the
 * signed-in user (internalOrderAction does), because the actor here is trusted.
 * Only roles with "orders.act" (Admin, Sales Person Executive) may act; others change nothing.
 */
export async function applyInternalOrderAction(
  actor: StaffUser & { id: string; role: string },
  formData: FormData
): Promise<StaffActionOutcome> {
  const orderId = String(formData.get("orderId") || "");
  const action = String(formData.get("action") || "");

  if (!canUser(actor, "orders", "act")) {
    await logActivity({
      actorId: actor.id,
      action: "ORDER_ACTION_REFUSED",
      entity: "DealerOrder",
      entityId: orderId,
      meta: { action, role: actor.role },
    });
    return "refused";
  }

  if (action === "retry-sync") await ignoreStaleTransition(() => syncQuotation(orderId, actor.id));
  if (action === "generate-pfi") await ignoreStaleTransition(() => generatePfi(orderId, actor.id));
  if (action === "confirm-payment" || action === "reject-payment") {
    const note = String(formData.get("note") || "").slice(0, 300);
    const paymentId = String(formData.get("paymentId") || "");
    let forceReceipt = false;
    let currencyId: number | undefined;
    if (action === "confirm-payment" && formData.get("receiptEdit") === "1") {
      const edited = parseReceiptEdits({
        amount: String(formData.get("amount") || ""),
        reference: String(formData.get("bankReference") || ""),
        journalId: Number(formData.get("journalId")),
        currencyId: Number(formData.get("currencyId")),
      });
      if (!edited.ok) return "invalid";
      const saved = await prisma.paymentRecord.updateMany({
        where: { id: paymentId, status: { in: ["SUBMITTED", "VERIFICATION"] } },
        data: {
          amount: edited.amount,
          bankReference: edited.reference,
          bankAccountNumber: edited.journal.accountNumber,
        },
      });
      if (saved.count === 0) return "stale";
      forceReceipt = true;
      currencyId = edited.currencyId;
    }
    const result = await ignoreStaleTransition(() =>
      reviewPayment(paymentId, actor.id, action === "confirm-payment", note, undefined, { forceReceipt, currencyId })
    );
    if (result === "odoo-failed") return "odoo-failed";
    if (result === "stale" || result == null) return "stale";
    // Await the full book → KRA → depot docs path so Confirm & Receipt does not return early.
    // maxDuration on the payment/order routes must cover Odoo fulfill (see payment page).
    if (action === "confirm-payment" && result === "done") {
      await resumeBookingIfNeeded(orderId, actor.id, { force: true });
    }
  }
  if (action === "retry-payment-odoo") await retryPaymentOdoo(String(formData.get("paymentId") || ""), actor.id);
  if (action === "continue-booking") await continuePaidOrder(orderId, actor.id, undefined, { force: true });
  return "done";
}
