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
  // Legacy mid-path statuses from the old all-in-one fulfill flow.
  "WAITING_KRA_INVOICE",
  "KRA_INVOICE_RECEIVED",
]);

/**
 * Continue book → operational depot docs when payment is clear (no eTIMS at this step).
 * Confirm & Receipt schedules this in the background so posting the payment returns quickly;
 * the explicit Book order action still awaits it.
 */
export async function resumeBookingIfNeeded(orderId: string, actorId: string, opts?: { pageView?: boolean }) {
  try {
    const paid = await prisma.dealerOrder.findUnique({
      where: { id: orderId },
      include: { proforma: true, payments: true },
    });
    if (!paid || !BOOKING_RESUME.has(paid.status)) return;
    const totals = paymentTotals(paid.proforma?.amount ?? paid.amountDue, paid.payments);
    if (totals.balanceCents !== 0) return;
    // A page view only finishes a booking someone else started; the Odoo note must not name the viewer.
    await continuePaidOrder(orderId, actorId, undefined, opts?.pageView ? null : actorId);
  } catch (error) {
    // A parallel Book order / payment confirm often wins the status race; do not overwrite a
    // successful booking with "stale transition" or Neon "transaction is aborted" noise.
    const after = await prisma.dealerOrder.findUnique({ where: { id: orderId }, select: { status: true } });
    if (after && !BOOKING_RESUME.has(after.status)) {
      await prisma.dealerOrder
        .update({ where: { id: orderId }, data: { fulfillmentError: null } })
        .catch(() => undefined);
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (/already updated by someone else|transaction is aborted|connection pool|Server has closed the connection/i.test(message)) {
      await prisma.dealerOrder
        .update({ where: { id: orderId }, data: { fulfillmentError: null } })
        .catch(() => undefined);
      return;
    }
    await prisma.dealerOrder
      .update({ where: { id: orderId }, data: { fulfillmentError: message.slice(0, 500) } })
      .catch(() => undefined);
  }
}

/** Background resume when staff open a mid-path order (safety net only). */
export function scheduleBookingResume(orderId: string, actorId: string) {
  try {
    after(() => resumeBookingIfNeeded(orderId, actorId, { pageView: true }));
  } catch {
    void resumeBookingIfNeeded(orderId, actorId, { pageView: true });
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
    // Receipting = post payment in Odoo. Booking (allocation + depot PDFs) continues in after()
    // so Confirm & Receipt is no longer blocked on the old all-in-one fulfill path.
    if (action === "confirm-payment" && result === "done") {
      try {
        after(() => resumeBookingIfNeeded(orderId, actor.id));
      } catch {
        void resumeBookingIfNeeded(orderId, actor.id);
      }
    }
  }
  if (action === "retry-payment-odoo") await retryPaymentOdoo(String(formData.get("paymentId") || ""), actor.id);
  if (action === "continue-booking") {
    await resumeBookingIfNeeded(orderId, actor.id);
  }
  return "done";
}
