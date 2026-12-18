/**
 * Reusable order financial settlement (Phase 1–2A).
 *
 * V = current full PFI value
 * R = verified order-specific receipted funds (CONFIRMED PaymentRecords)
 * A = credit already allocated / committed to this order
 * C = additional eligible customer credit (display / projection; booking uses R+A only)
 * P = pending / unreceipted payment confirmations
 *
 * Order-specific surplus (max(0, R+A - V)) is distinct from Available Customer Credit.
 */
import { toCents, centsToAmount, paymentTotals, type PaymentTotals } from "@/lib/orders/payments";
import type { PaymentState } from "@prisma/client";

export type SettlementPayment = {
  amount: string;
  status: PaymentState;
  odooPaymentId?: number | null;
  odooState?: string | null;
};

export type ExternalCreditSnapshot = {
  status: "verified" | "unavailable" | "unverified";
  /** Display-only prepayment available from Odoo when verified. */
  prepaymentAvailable: string | null;
  prepaymentReserved: string | null;
  verifiedAt: string | null;
  message: string | null;
  /** True when Odoo ledger reservation create is supported for TRI. */
  allocatable: boolean;
};

export type OrderSettlement = {
  pfiValue: string | null;
  pfiValueCents: number | null;
  receiptedCents: number;
  receipted: string;
  pendingCents: number;
  pending: string;
  allocatedCreditCents: number;
  allocatedCredit: string;
  /** Eligible C for projection UI — does not alone authorize booking. */
  additionalCreditCents: number;
  additionalCredit: string;
  actualSettledCents: number;
  actualSettled: string;
  eligibleSettlementCents: number;
  eligibleSettlement: string;
  outstandingCents: number;
  outstanding: string;
  projectedOutstandingCents: number;
  projectedOutstanding: string;
  /** Credit still needed to fully fund after R+A (capped by C). */
  additionalCreditRequiredCents: number;
  additionalCreditRequired: string;
  orderSurplusCents: number;
  orderSurplus: string;
  financiallyEligibleForBooking: boolean;
  externalCredit: ExternalCreditSnapshot;
};

const ZERO_CREDIT: ExternalCreditSnapshot = {
  status: "unavailable",
  prepaymentAvailable: null,
  prepaymentReserved: null,
  verifiedAt: null,
  message: "Customer credit could not be verified against Odoo.",
  allocatable: false,
};

/**
 * Only CONFIRMED payments with a successful Odoo post (or portal-only confirm when Odoo payments off)
 * count as receipted. Pending SUBMITTED/VERIFICATION never contribute to R.
 */
export function isVerifiedReceipt(payment: SettlementPayment): boolean {
  if (payment.status !== "CONFIRMED") return false;
  if (payment.odooPaymentId != null) {
    const state = (payment.odooState || "").toLowerCase();
    if (state && state !== "posted") return false;
  }
  return true;
}

export function computeOrderSettlement(input: {
  pfiAmount: string | null | undefined;
  payments: SettlementPayment[];
  allocatedCreditCents?: number;
  /**
   * Eligible available customer credit (C) for projection.
   * Booking eligibility uses R+A only; allocate C into A before booking.
   */
  additionalCreditCents?: number;
  externalCredit?: ExternalCreditSnapshot | null;
}): OrderSettlement {
  const totals: PaymentTotals = paymentTotals(input.pfiAmount, input.payments);
  const receiptedCents = input.payments
    .filter(isVerifiedReceipt)
    .reduce((sum, p) => sum + (toCents(p.amount) ?? 0), 0);
  const pendingCents = totals.waitingCents;
  const allocatedCreditCents = Math.max(0, input.allocatedCreditCents ?? 0);
  const additionalCreditCents = Math.max(0, input.additionalCreditCents ?? 0);
  const pfiValueCents = totals.totalCents;
  const actualSettledCents = receiptedCents + allocatedCreditCents;
  const eligibleSettlementCents = actualSettledCents + additionalCreditCents;
  const outstandingCents =
    pfiValueCents == null ? 0 : Math.max(0, pfiValueCents - actualSettledCents);
  const projectedOutstandingCents =
    pfiValueCents == null ? 0 : Math.max(0, pfiValueCents - eligibleSettlementCents);
  const additionalCreditRequiredCents = Math.min(additionalCreditCents, outstandingCents);
  const orderSurplusCents =
    pfiValueCents == null ? 0 : Math.max(0, actualSettledCents - pfiValueCents);
  // Booking requires actual settled funds (R+A), not projected C.
  const financiallyEligibleForBooking =
    pfiValueCents != null && pfiValueCents >= 0 && actualSettledCents >= pfiValueCents;

  return {
    pfiValue: pfiValueCents == null ? null : centsToAmount(pfiValueCents),
    pfiValueCents,
    receiptedCents,
    receipted: centsToAmount(receiptedCents),
    pendingCents,
    pending: centsToAmount(pendingCents),
    allocatedCreditCents,
    allocatedCredit: centsToAmount(allocatedCreditCents),
    additionalCreditCents,
    additionalCredit: centsToAmount(additionalCreditCents),
    actualSettledCents,
    actualSettled: centsToAmount(actualSettledCents),
    eligibleSettlementCents,
    eligibleSettlement: centsToAmount(eligibleSettlementCents),
    outstandingCents,
    outstanding: centsToAmount(outstandingCents),
    projectedOutstandingCents,
    projectedOutstanding: centsToAmount(projectedOutstandingCents),
    additionalCreditRequiredCents,
    additionalCreditRequired: centsToAmount(additionalCreditRequiredCents),
    orderSurplusCents,
    orderSurplus: centsToAmount(orderSurplusCents),
    financiallyEligibleForBooking,
    externalCredit: input.externalCredit ?? ZERO_CREDIT,
  };
}

export function unavailableExternalCredit(message?: string): ExternalCreditSnapshot {
  return {
    ...ZERO_CREDIT,
    message: message ?? ZERO_CREDIT.message,
  };
}

export function verifiedExternalCredit(input: {
  prepaymentAvailable: string;
  prepaymentReserved: string;
  verifiedAt: string;
  allocatable?: boolean;
}): ExternalCreditSnapshot {
  return {
    status: "verified",
    prepaymentAvailable: input.prepaymentAvailable,
    prepaymentReserved: input.prepaymentReserved,
    verifiedAt: input.verifiedAt,
    message: null,
    allocatable: Boolean(input.allocatable),
  };
}
