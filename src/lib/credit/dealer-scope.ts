/**
 * Dealer-facing credit/settlement reads — always scoped to one dealerOrganizationId.
 * Reuses Phase 2A services; never trusts client-supplied org/partner ids.
 */
import type { CustomerCreditTxnType, PaymentState } from "@prisma/client";
import {
  creditMoneyLabel,
  formatSyncStamp,
  statusPillClass,
  statusPillLabel,
} from "@/lib/credit/display";
import {
  getVerifiedPartnerCredit,
  listCreditTransactions,
  settlementForOrder,
  type VerifiedPartnerCredit,
} from "@/lib/credit/service";
import { getCommittedAllocationCents } from "@/lib/credit/allocations";
import { centsToAmount } from "@/lib/orders/payments";
import type { OrderSettlement } from "@/lib/orders/financial-settlement";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/orders/money";

export type DealerCreditVerificationStatus =
  | "VERIFIED"
  | "STALE"
  | "UNAVAILABLE"
  | "UNMAPPED"
  | "ZERO";

export type DealerCreditSummary = {
  dealerOrganizationId: string;
  status: DealerCreditVerificationStatus;
  statusLabel: string;
  statusClass: string;
  availableCents: number | null;
  availableLabel: string;
  availableKnown: boolean;
  reservedCents: number | null;
  reservedLabel: string;
  pendingOrderPaymentsCents: number;
  pendingOrderPaymentsLabel: string;
  pendingOrderPaymentCount: number;
  pendingAdvancePaymentsCents: number;
  pendingAdvancePaymentsLabel: string;
  verifiedAt: string | null;
  syncLabel: string | null;
  advancePaymentsLabel: string;
  hint: string;
};

export type DealerCreditHistoryRow = {
  id: string;
  source: "neon" | "payment";
  createdAt: string;
  reference: string;
  type: string;
  typeLabel: string;
  description: string;
  amountCents: number;
  amountLabel: string;
  direction: "in" | "out" | "neutral";
  statusLabel: string;
  orderId: string | null;
  orderReference: string | null;
};

const TXN_LABEL: Record<string, string> = {
  AMENDMENT_SURPLUS: "Amendment surplus",
  OVERPAYMENT_SURPLUS: "Overpayment surplus",
  ALLOCATION: "Credit allocation",
  RELEASE: "Credit release",
  REVERSAL: "Credit reversal",
  OPENING_SNAPSHOT: "Verified snapshot",
  DEPOSIT_SYNC: "Deposit sync",
};

function dealerFacingStatus(credit: VerifiedPartnerCredit | null): DealerCreditVerificationStatus {
  if (!credit) return "UNMAPPED";
  if (credit.status === "UNAVAILABLE") return "UNAVAILABLE";
  if (credit.status === "STALE") return "STALE";
  if (credit.status === "VERIFIED" && credit.availableCents === 0) return "ZERO";
  if (credit.status === "VERIFIED") return "VERIFIED";
  return "UNAVAILABLE";
}

function dealerHint(status: DealerCreditVerificationStatus): string {
  if (status === "VERIFIED" || status === "ZERO") return "Available for future order settlement.";
  if (status === "STALE") return "Last-known balance — re-verified when you settle an order.";
  if (status === "UNMAPPED") return "Customer account is not linked for credit yet.";
  return "Credit could not be verified right now.";
}

/** Org-scoped credit summary for dashboard + history KPIs. */
export async function getDealerCreditSummary(dealerOrganizationId: string): Promise<DealerCreditSummary> {
  const credit = await getVerifiedPartnerCredit(dealerOrganizationId, { refresh: false });
  const status = dealerFacingStatus(credit);
  const displayStatus =
    status === "ZERO" ? "VERIFIED" : status === "UNMAPPED" ? "UNMAPPED" : credit?.status ?? "UNAVAILABLE";

  const available =
    status === "UNMAPPED" || status === "UNAVAILABLE"
      ? { text: "—", known: false as const }
      : creditMoneyLabel(credit?.availableCents ?? 0, displayStatus);
  const reserved =
    status === "UNMAPPED" || status === "UNAVAILABLE"
      ? { text: "—", known: false as const }
      : creditMoneyLabel(credit?.reservedCents ?? 0, displayStatus);

  const [pendingPayments, pendingAdvances] = await Promise.all([
    prisma.paymentRecord.findMany({
      where: {
        kind: "ORDER",
        order: { dealerOrganizationId },
        status: { in: ["SUBMITTED", "VERIFICATION"] },
      },
      select: { amount: true },
    }),
    prisma.paymentRecord.findMany({
      where: {
        kind: "ADVANCE",
        dealerOrganizationId,
        status: { in: ["SUBMITTED", "VERIFICATION"] },
      },
      select: { amount: true },
    }),
  ]);
  const sumAmounts = (rows: { amount: string }[]) => {
    let total = 0;
    for (const p of rows) {
      const n = Math.round(Number(p.amount) * 100);
      if (Number.isFinite(n)) total += Math.max(0, n);
    }
    return total;
  };
  const pendingCents = sumAmounts(pendingPayments);
  const pendingAdvanceCents = sumAmounts(pendingAdvances);

  const verifiedAt = credit?.verifiedAt ?? null;
  return {
    dealerOrganizationId,
    status,
    statusLabel: status === "ZERO" ? "Verified" : statusPillLabel(displayStatus),
    statusClass: status === "ZERO" ? "is-verified" : statusPillClass(displayStatus),
    availableCents: available.known ? credit?.availableCents ?? 0 : null,
    availableLabel: available.text,
    availableKnown: available.known,
    reservedCents: reserved.known ? credit?.reservedCents ?? 0 : null,
    reservedLabel: reserved.text,
    pendingOrderPaymentsCents: pendingCents,
    pendingOrderPaymentsLabel: formatKes(centsToAmount(pendingCents)),
    pendingOrderPaymentCount: pendingPayments.length,
    pendingAdvancePaymentsCents: pendingAdvanceCents,
    pendingAdvancePaymentsLabel: formatKes(centsToAmount(pendingAdvanceCents)),
    verifiedAt,
    syncLabel: formatSyncStamp(verifiedAt),
    advancePaymentsLabel: formatKes(centsToAmount(pendingAdvanceCents)),
    hint: dealerHint(status),
  };
}

export type DealerCreditCardActivity = {
  totalPaymentsLabel: string;
  confirmedPaymentsLabel: string;
  pendingVerificationLabel: string;
  /** Latest confirmed order payment, when one exists. */
  latestPayment: { amountLabel: string; whenLabel: string } | null;
  /** Latest credit allocation. Amount is zero when nothing has been applied. */
  creditApplied: { amountLabel: string; whenLabel: string | null };
};

function activityStamp(at: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Nairobi",
  }).format(at);
}

/** Dashboard credit card: payment totals plus the latest payment and credit allocation. */
export async function getDealerCreditCardActivity(
  dealerOrganizationId: string,
): Promise<DealerCreditCardActivity> {
  const [payments, allocation] = await Promise.all([
    prisma.paymentRecord.findMany({
      where: { kind: "ORDER", order: { dealerOrganizationId }, status: { not: "REJECTED" } },
      select: { amount: true, status: true, createdAt: true },
    }),
    prisma.customerCreditTransaction.findFirst({
      where: { dealerOrganizationId, type: "ALLOCATION" },
      orderBy: { createdAt: "desc" },
      select: { amountCents: true, createdAt: true },
    }),
  ]);

  let totalCents = 0;
  let confirmedCents = 0;
  let pendingCents = 0;
  let latestPayment: { cents: number; at: Date } | null = null;
  for (const payment of payments) {
    const cents = Math.round(Number(payment.amount) * 100);
    if (!Number.isFinite(cents)) continue;
    const amount = Math.max(0, cents);
    totalCents += amount;
    if (payment.status === "CONFIRMED") {
      confirmedCents += amount;
      const at = payment.createdAt;
      if (!latestPayment || at.getTime() > latestPayment.at.getTime()) {
        latestPayment = { cents: amount, at };
      }
    } else if (payment.status === "SUBMITTED" || payment.status === "VERIFICATION") {
      pendingCents += amount;
    }
  }

  return {
    totalPaymentsLabel: formatKes(centsToAmount(totalCents)),
    confirmedPaymentsLabel: formatKes(centsToAmount(confirmedCents)),
    pendingVerificationLabel: formatKes(centsToAmount(pendingCents)),
    latestPayment: latestPayment
      ? { amountLabel: formatKes(centsToAmount(latestPayment.cents)), whenLabel: activityStamp(latestPayment.at) }
      : null,
    creditApplied: {
      amountLabel: formatKes(centsToAmount(Math.abs(allocation?.amountCents ?? 0))),
      whenLabel: allocation ? activityStamp(allocation.createdAt) : null,
    },
  };
}

/** Settlement for an order owned by the given dealer org; null if not found / wrong org. */
export async function getDealerOrderSettlement(
  orderId: string,
  dealerOrganizationId: string
): Promise<OrderSettlement | null> {
  const order = await prisma.dealerOrder.findFirst({
    where: { id: orderId, dealerOrganizationId },
    select: { id: true },
  });
  if (!order) return null;
  return settlementForOrder(order.id);
}

export async function getDealerOrderAllocatedCreditCents(
  orderId: string,
  dealerOrganizationId: string
): Promise<number> {
  const order = await prisma.dealerOrder.findFirst({
    where: { id: orderId, dealerOrganizationId },
    select: { id: true },
  });
  if (!order) return 0;
  return getCommittedAllocationCents(order.id);
}

type HistoryFilters = {
  q?: string;
  tab?: "credit" | "payments" | "all";
  /** ISO date start (inclusive) */
  from?: string | null;
  to?: string | null;
  limit?: number;
  offset?: number;
};

/** Combined credit movements + order payment confirmations for one dealer org. */
export async function listDealerCreditHistory(
  dealerOrganizationId: string,
  filters: HistoryFilters = {}
): Promise<{ rows: DealerCreditHistoryRow[]; total: number }> {
  const tab = filters.tab ?? "all";
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  const offset = Math.max(0, filters.offset ?? 0);
  const q = (filters.q || "").trim().toLowerCase();
  const fromMs = filters.from ? Date.parse(filters.from) : NaN;
  const toMs = filters.to ? Date.parse(filters.to) : NaN;

  const rows: DealerCreditHistoryRow[] = [];

  if (tab === "credit" || tab === "all") {
    const txns = await listCreditTransactions(dealerOrganizationId, 200);
    const orderIds = [...new Set(txns.map((t) => t.orderId).filter(Boolean))] as string[];
    const orderRows =
      orderIds.length > 0
        ? await prisma.dealerOrder.findMany({
            where: { dealerOrganizationId, id: { in: orderIds } },
            select: { id: true, reference: true },
          })
        : [];
    const orderById = new Map(orderRows.map((o) => [o.id, o] as const));
    for (const t of txns) {
      // Snapshots are verification, not deposits — include as neutral read-only rows
      const isSnapshot = t.type === ("OPENING_SNAPSHOT" as CustomerCreditTxnType);
      const isDepositPointer = t.type === "DEPOSIT_SYNC";
      const order = t.orderId ? orderById.get(t.orderId) : undefined;
      const direction: DealerCreditHistoryRow["direction"] =
        isSnapshot || isDepositPointer ? "neutral" : t.amountCents >= 0 ? "in" : "out";
      const abs = Math.abs(t.amountCents);
      const signed =
        direction === "neutral"
          ? formatKes(centsToAmount(abs))
          : `${direction === "in" ? "+" : "−"} ${formatKes(centsToAmount(abs))}`;
      rows.push({
        id: `txn:${t.id}`,
        source: "neon",
        createdAt: t.createdAt,
        reference: t.odooSourceRef || order?.reference || t.id.slice(0, 10),
        type: t.type,
        typeLabel: isSnapshot ? "Verification snapshot" : TXN_LABEL[t.type] ?? t.type,
        description: t.note || (isSnapshot ? "Read-only balance verification" : TXN_LABEL[t.type] ?? t.type),
        amountCents: t.amountCents,
        amountLabel: signed,
        direction,
        statusLabel: isSnapshot ? "Verified" : direction === "out" ? "Completed" : "Confirmed",
        orderId: order?.id ?? null,
        orderReference: order?.reference ?? null,
      });
    }
  }

  if (tab === "payments" || tab === "all") {
    const payments = await prisma.paymentRecord.findMany({
      where: {
        OR: [{ order: { dealerOrganizationId } }, { kind: "ADVANCE", dealerOrganizationId }],
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { order: { select: { id: true, reference: true } } },
    });
    for (const p of payments) {
      const cents = Math.round(Number(p.amount) * 100);
      if (!Number.isFinite(cents)) continue;
      const statusMap: Record<PaymentState, string> = {
        SUBMITTED: "Pending verification",
        VERIFICATION: "Pending verification",
        CONFIRMED: "Receipted",
        REJECTED: "Rejected",
      };
      const pending = p.status === "SUBMITTED" || p.status === "VERIFICATION";
      const advance = p.kind === "ADVANCE";
      rows.push({
        id: `pay:${p.id}`,
        source: "payment",
        createdAt: p.createdAt.toISOString(),
        reference: advance
          ? p.reference || p.bankReference || p.id.slice(0, 10)
          : p.bankReference || p.mpesaCode || p.transactionReference || p.id.slice(0, 10),
        type: advance ? (pending ? "PENDING_ADVANCE" : "ADVANCE_PAYMENT") : pending ? "PENDING_PAYMENT" : "ORDER_PAYMENT",
        typeLabel: advance
          ? pending
            ? "Pending advance payment"
            : "Advance payment"
          : pending
            ? "Pending order payment"
            : "Order payment",
        description: advance
          ? `Advance payment ${p.reference ?? ""}`.trim()
          : `Payment for ${p.order?.reference ?? "order"}`,
        amountCents: cents,
        amountLabel: formatKes(centsToAmount(cents)),
        direction: "neutral",
        statusLabel: statusMap[p.status] ?? p.status,
        orderId: p.order?.id ?? null,
        orderReference: p.order?.reference ?? null,
      });
    }
  }

  let filtered = rows;
  if (Number.isFinite(fromMs)) {
    filtered = filtered.filter((r) => Date.parse(r.createdAt) >= fromMs);
  }
  if (Number.isFinite(toMs)) {
    filtered = filtered.filter((r) => Date.parse(r.createdAt) <= toMs);
  }
  if (q) {
    filtered = filtered.filter(
      (r) =>
        r.reference.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.typeLabel.toLowerCase().includes(q) ||
        (r.orderReference || "").toLowerCase().includes(q)
    );
  }

  filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const total = filtered.length;
  return { rows: filtered.slice(offset, offset + limit), total };
}
