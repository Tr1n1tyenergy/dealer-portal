import type { DealerOrderStatus } from "@prisma/client";
import type { PayPfiPanelProps } from "@/components/dealer/pay-pfi-panel";
import { centsToAmount, paymentTotals, type PaymentLike } from "@/lib/orders/payments";

/** Orders that may open the Pay PFI modal (must also have a PFI and a balance left). */
export const DEALER_PAYABLE_STATUSES: DealerOrderStatus[] = [
  "AWAITING_PAYMENT",
  "PAYMENT_EXCEPTION",
  "PAYMENT_VERIFICATION",
];

export type PayableOrderForPayPfi = {
  id: string;
  reference: string;
  amountDue: string | null;
  odooQuotationNumber: string | null;
  station: { name: string };
  dealerOrganization: { name: string };
  proforma: {
    number: string;
    amount: string;
    subtotal: string | null;
    vatAmount: string | null;
    vatRate: string | null;
  } | null;
  payments: PaymentLike[];
};

/** Map a payable order (+ org) into Pay PFI modal props; null when nothing is left to pay. */
export function toPayPfiProps(
  order: PayableOrderForPayPfi,
  options?: {
    allocatedCreditCents?: number;
    availableCreditLabel?: string | null;
    availableCreditStatus?: string | null;
    availableCreditKnown?: boolean;
  }
): PayPfiPanelProps | null {
  if (!order.proforma) return null;
  const totals = paymentTotals(order.proforma.amount ?? order.amountDue, order.payments);
  if (totals.totalCents == null) return null;
  const allocated = Math.max(0, options?.allocatedCreditCents ?? 0);
  const settled = totals.confirmedCents + allocated;
  const remaining = Math.max(0, totals.totalCents - settled - totals.waitingCents);
  // Fully settled (receipts + committed credit) — do not prompt for more payment.
  if (settled >= totals.totalCents) return null;
  if (remaining <= 0 && totals.waitingCents > 0) {
    // Waiting payments cover the rest — still allow pay while verification is open.
  } else if (remaining <= 0) {
    return null;
  }
  const balanceCents = Math.max(remaining, totals.balanceCents ?? 0);
  if (!balanceCents) return null;
  return {
    orderId: order.id,
    orderReference: order.reference,
    pfiNumber: order.proforma.number || order.odooQuotationNumber,
    stationName: order.station.name,
    organizationName: order.dealerOrganization.name,
    totalAmount: centsToAmount(totals.totalCents),
    paidAmount: centsToAmount(totals.confirmedCents),
    waitingAmount: centsToAmount(totals.waitingCents),
    balance: centsToAmount(balanceCents),
    subtotal: order.proforma.subtotal,
    vatAmount: order.proforma.vatAmount,
    vatRate: order.proforma.vatRate,
    availableCreditLabel: options?.availableCreditLabel ?? null,
    availableCreditStatus: options?.availableCreditStatus ?? null,
    availableCreditKnown: options?.availableCreditKnown ?? false,
  };
}

export type PayPfiCreditOptions = {
  allocatedCreditCents?: number;
  availableCreditLabel?: string | null;
  availableCreditStatus?: string | null;
  availableCreditKnown?: boolean;
  awaitingQuotationApproval?: boolean;
};

/** The Pay button on one order's own page: that order or nothing, never a different PFI. */
export function payPfiForOrder(
  order: PayableOrderForPayPfi & { status: DealerOrderStatus },
  options?: PayPfiCreditOptions
): PayPfiPanelProps | null {
  // Funded but waiting on HOD quotation approval — show status, not “pay more”.
  if (options?.awaitingQuotationApproval) return null;
  return DEALER_PAYABLE_STATUSES.includes(order.status) ? toPayPfiProps(order, options) : null;
}
