"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireDealer, requireInternal } from "@/lib/session";
import { OrderInputError } from "@/lib/orders/order-input";
import { paymentClaimKey } from "@/lib/orders/payments";
import { parseReceiptEdits } from "@/lib/orders/receipt-preview";
import { reviewPayment } from "@/lib/orders/service";
import { submitAdvancePayment } from "@/lib/orders/advance-payments";
import { stationDisplayName } from "@/lib/stations/display";
import { emitAdvancePaymentEvent } from "@/lib/orders/lifecycle-notify/emit";

export type AdvanceSubmitState = { error: string } | null;

/** Dealer confirmation of a transfer that is not tied to an order. */
export async function advancePaymentAction(_prev: AdvanceSubmitState, formData: FormData): Promise<AdvanceSubmitState> {
  const session = await requireDealer();
  const dealerOrganizationId = session.user.dealerOrganizationId;
  if (!dealerOrganizationId) return { error: "Your account is not linked to a customer." };
  const method = String(formData.get("method") || "");
  if (method !== "MANUAL") return { error: "Only a manual bank payment can be submitted." };

  let created: { paymentId: string; reference: string };
  try {
    created = await submitAdvancePayment({
      actorId: session.user.id,
      dealerOrganizationId,
      amount: String(formData.get("amount") || ""),
      bankReference: String(formData.get("bankReference") || ""),
      bankAccountNumber: String(formData.get("bankAccountNumber") || ""),
      note: String(formData.get("note") || "").slice(0, 300),
    });
  } catch (error) {
    if (error instanceof OrderInputError) return { error: error.message };
    throw error;
  }

  const org = await prisma.dealerOrganization.findUnique({
    where: { id: dealerOrganizationId },
    select: {
      name: true,
      stations: { select: { name: true, tradingName: true } },
    },
  });
  const station =
    org?.stations.length === 1 ? stationDisplayName(org.stations[0]) : "Customer account";
  await emitAdvancePaymentEvent({
    dealerOrganizationId,
    type: "ADVANCE_PAYMENT_SUBMITTED",
    idempotencyKey: `advance.submitted:${created.paymentId}`,
    reference: created.reference,
    dealerName: org?.name ?? "Dealer",
    stationName: station,
    amount: String(formData.get("amount") || ""),
    bankReference: String(formData.get("bankReference") || ""),
    paymentId: created.paymentId,
  }).catch((error) => console.error("[advance] submit notice failed", error));

  revalidatePath("/dealer/dashboard");
  revalidatePath("/dealer/credit");
  revalidatePath("/intelligence/retail/customer-credit");
  return null;
}

function advanceBack(paymentId: string) {
  return `/intelligence/retail/customer-credit/advances/${paymentId}`;
}

/** Staff receipt or flag for a standalone advance. Never settles an order. */
export async function advancePaymentReviewAction(formData: FormData) {
  const session = await requireInternal();
  const mayAct = canUser(session.user, "customerCredit", "act") || canUser(session.user, "orders", "act");
  const paymentId = String(formData.get("paymentId") || "");
  const list = "/intelligence/retail/customer-credit?tab=advance";
  if (!mayAct || !paymentId) redirect(list);

  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    select: { id: true, kind: true, orderId: true, method: true },
  });
  if (!payment || payment.kind !== "ADVANCE" || payment.orderId != null) redirect(list);

  const action = String(formData.get("action") || "");
  const back = advanceBack(paymentId);
  let currencyId: number | undefined;
  if (action === "confirm-advance-payment" && formData.get("receiptEdit") === "1") {
    const edited = parseReceiptEdits({
      amount: String(formData.get("amount") || ""),
      reference: String(formData.get("bankReference") || ""),
      journalId: Number(formData.get("journalId")),
      currencyId: Number(formData.get("currencyId")),
    });
    if (!edited.ok) redirect(`${back}?error=1`);
    try {
      const saved = await prisma.paymentRecord.updateMany({
        where: { id: paymentId, kind: "ADVANCE", status: { in: ["SUBMITTED", "VERIFICATION"] } },
        data: {
          amount: edited.amount,
          bankReference: edited.reference,
          bankAccountNumber: edited.journal.accountNumber,
          claimKey: paymentClaimKey({
            method: "MANUAL",
            bankAccountNumber: edited.journal.accountNumber,
            bankReference: edited.reference,
          }),
        },
      });
      if (saved.count === 0) redirect(`${back}?error=stale`);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        redirect(`${back}?error=duplicate`);
      }
      throw error;
    }
    currencyId = edited.currencyId;
  }

  const accept = action === "confirm-advance-payment";
  const note = String(formData.get("note") || "").slice(0, 300);
  const result = await reviewPayment(paymentId, session.user.id, accept, note, undefined, {
    forceReceipt: accept,
    currencyId,
  });

  revalidatePath("/intelligence/retail/customer-credit");
  revalidatePath(back);
  revalidatePath("/dealer/dashboard");
  revalidatePath("/dealer/credit");

  if (result === "odoo-failed") redirect(`${back}?error=odoo`);
  if (result !== "done") redirect(`${back}?error=stale`);
  redirect(list);
}
