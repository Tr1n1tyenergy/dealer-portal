/**
 * Standalone advance payments: dealer confirmation without an order, staff receipt
 * through the same Odoo prepayment draft used for order payments (no sale order).
 */
import { Prisma, type PaymentState } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nairobiParts } from "@/lib/time/nairobi";
import { stationDisplayName } from "@/lib/stations/display";
import {
  OrderInputError,
  parsePaymentAmount,
} from "@/lib/orders/order-input";
import { formatKes } from "@/lib/orders/money";
import {
  bankAccountByNumber,
  centsToAmount,
  payableBankAccountByNumber,
  paymentClaimKey,
  toCents,
} from "@/lib/orders/payments";

const REFERENCE_USED = "This reference has already been used.";

export type AdvanceListStatus = "all" | "pending" | "receipted" | "rejected";

export type AdvancePaymentRow = {
  id: string;
  reference: string;
  dealerName: string;
  stationLabel: string;
  bankLabel: string;
  bankReference: string;
  amount: string;
  amountCents: number;
  submittedAt: Date;
  status: PaymentState;
  odooError: string | null;
  open: boolean;
};

export type AdvanceMetrics = {
  pendingCount: number;
  pendingCents: number;
  receiptedCount: number;
  receiptedCents: number;
  rejectedCount: number;
  rejectedCents: number;
};

const PENDING: PaymentState[] = ["SUBMITTED", "VERIFICATION"];

export function advanceStatusLabel(status: PaymentState, odooError: string | null): string {
  if (odooError && (status === "SUBMITTED" || status === "VERIFICATION")) return "Processing failed";
  if (status === "SUBMITTED" || status === "VERIFICATION") return "Pending verification";
  if (status === "CONFIRMED") return "Receipted";
  if (status === "REJECTED") return "Rejected";
  return status;
}

export function summarizeAdvancePayments(
  rows: Array<{ status: PaymentState; amount: string; createdAt: Date }>,
  rangeStart: Date | null
): AdvanceMetrics {
  const metrics: AdvanceMetrics = {
    pendingCount: 0,
    pendingCents: 0,
    receiptedCount: 0,
    receiptedCents: 0,
    rejectedCount: 0,
    rejectedCents: 0,
  };
  for (const row of rows) {
    const cents = Math.max(0, toCents(row.amount) ?? 0);
    if (PENDING.includes(row.status)) {
      metrics.pendingCount += 1;
      metrics.pendingCents += cents;
      continue;
    }
    if (rangeStart && row.createdAt < rangeStart) continue;
    if (row.status === "CONFIRMED") {
      metrics.receiptedCount += 1;
      metrics.receiptedCents += cents;
    } else if (row.status === "REJECTED") {
      metrics.rejectedCount += 1;
      metrics.rejectedCents += cents;
    }
  }
  return metrics;
}

export function advanceRangeStart(range: string, now = new Date()): Date | null {
  if (range === "all") return null;
  const days = range === "90" ? 90 : 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

async function nextAdvanceReference(tx: Prisma.TransactionClient): Promise<string> {
  const { year } = nairobiParts();
  const row = await tx.advancePaymentSequence.upsert({
    where: { year },
    create: { year, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  return `AP-${year}-${String(row.lastNumber).padStart(6, "0")}`;
}

/**
 * Dealer submits confirmation of money already transferred. Does not post in Odoo
 * and does not change available credit.
 */
export async function submitAdvancePayment(params: {
  actorId: string;
  dealerOrganizationId: string;
  amount: string;
  bankReference: string;
  bankAccountNumber: string;
  note?: string;
}): Promise<{ paymentId: string; reference: string }> {
  const parsed = parsePaymentAmount(params.amount);
  if (!parsed.ok) throw new OrderInputError(parsed.message);
  const bankReference = params.bankReference.trim();
  if (!bankReference) throw new OrderInputError("Enter the bank reference from your bank.");
  const account = payableBankAccountByNumber(params.bankAccountNumber);
  if (!account) throw new OrderInputError("Choose the Trinity account you paid to.");

  const org = await prisma.dealerOrganization.findUnique({
    where: { id: params.dealerOrganizationId },
    select: {
      id: true,
      odooPartnerId: true,
      stations: {
        select: { id: true, odooPartnerId: true },
      },
    },
  });
  if (!org) throw new OrderInputError("Customer account not found.");
  const partnerId = org.odooPartnerId ?? org.stations.find((s) => s.odooPartnerId != null)?.odooPartnerId ?? null;
  if (!partnerId) {
    throw new OrderInputError("This account is not linked to an Odoo customer yet.");
  }
  const stationId = org.stations.length === 1 ? org.stations[0].id : null;
  const claimKey = paymentClaimKey({
    method: "MANUAL",
    bankAccountNumber: account.accountNumber,
    bankReference,
  });

  try {
    return await prisma.$transaction(async (tx) => {
      const reference = await nextAdvanceReference(tx);
      const payment = await tx.paymentRecord.create({
        data: {
          kind: "ADVANCE",
          reference,
          orderId: null,
          dealerOrganizationId: org.id,
          stationId,
          amount: parsed.value,
          submittedAmount: parsed.value,
          method: "MANUAL",
          bankReference,
          bankAccountNumber: account.accountNumber,
          claimKey,
          note: params.note?.trim() || null,
          submittedById: params.actorId,
          status: "SUBMITTED",
        },
      });
      return { paymentId: payment.id, reference };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new OrderInputError(REFERENCE_USED);
    }
    throw error;
  }
}

function bankShort(bank: string | null | undefined): string {
  const text = bank ?? "";
  if (/equity/i.test(text)) return "EQUITY";
  if (/kcb/i.test(text)) return "KCB";
  return text.split(" ")[0] || "Bank";
}

export async function listAdvancePayments(input: {
  q?: string;
  status?: AdvanceListStatus;
  range?: string;
  sort?: "submitted" | "amount" | "reference";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}): Promise<{ rows: AdvancePaymentRow[]; total: number; metrics: AdvanceMetrics }> {
  const payments = await prisma.paymentRecord.findMany({
    where: { kind: "ADVANCE" },
    orderBy: { createdAt: "desc" },
    include: {
      dealerOrganization: { select: { name: true } },
      station: { select: { name: true, tradingName: true } },
    },
  });

  const rangeStart = advanceRangeStart(input.range ?? "30");
  const metrics = summarizeAdvancePayments(
    payments.map((p) => ({ status: p.status, amount: p.amount, createdAt: p.createdAt })),
    rangeStart
  );

  const q = (input.q ?? "").trim().toLowerCase();
  const status = input.status ?? "all";
  const rows = payments.filter((payment) => {
    if (status === "pending" && !PENDING.includes(payment.status)) return false;
    if (status === "receipted" && payment.status !== "CONFIRMED") return false;
    if (status === "rejected" && payment.status !== "REJECTED") return false;
    if (status !== "pending" && status !== "all" && rangeStart && payment.createdAt < rangeStart) return false;
    if (status === "all" && payment.status !== "SUBMITTED" && payment.status !== "VERIFICATION") {
      if (rangeStart && payment.createdAt < rangeStart) return false;
    }
    if (!q) return true;
    const station = payment.station ? stationDisplayName(payment.station) : "";
    const hay = [
      payment.reference,
      payment.dealerOrganization?.name,
      station,
      payment.bankReference,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  const dir = input.dir === "asc" ? 1 : -1;
  const sort = input.sort ?? "submitted";
  rows.sort((a, b) => {
    if (sort === "amount") return ((toCents(a.amount) ?? 0) - (toCents(b.amount) ?? 0)) * dir;
    if (sort === "reference") return (a.reference ?? "").localeCompare(b.reference ?? "") * dir;
    return (a.createdAt.getTime() - b.createdAt.getTime()) * dir;
  });

  const pageSize = Math.min(50, Math.max(1, input.pageSize ?? 8));
  const page = Math.max(1, input.page ?? 1);
  const total = rows.length;
  const slice = rows.slice((page - 1) * pageSize, page * pageSize);

  return {
    total,
    metrics,
    rows: slice.map((payment) => {
      const account = bankAccountByNumber(payment.bankAccountNumber);
      const cents = toCents(payment.amount) ?? 0;
      return {
        id: payment.id,
        reference: payment.reference ?? payment.id.slice(0, 10),
        dealerName: payment.dealerOrganization?.name ?? "Dealer",
        stationLabel: payment.station ? stationDisplayName(payment.station) : "Customer account",
        bankLabel: bankShort(account?.bank),
        bankReference: payment.bankReference ?? "—",
        amount: formatKes(centsToAmount(cents)),
        amountCents: cents,
        submittedAt: payment.createdAt,
        status: payment.status,
        odooError: payment.odooError,
        open: PENDING.includes(payment.status),
      };
    }),
  };
}

/** Pending advance totals per dealer org, for the overview column. Not added to available credit. */
export async function pendingAdvanceCentsByDealer(): Promise<Map<string, number>> {
  const rows = await prisma.paymentRecord.findMany({
    where: { kind: "ADVANCE", status: { in: PENDING }, dealerOrganizationId: { not: null } },
    select: { dealerOrganizationId: true, amount: true },
  });
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.dealerOrganizationId) continue;
    map.set(row.dealerOrganizationId, (map.get(row.dealerOrganizationId) ?? 0) + Math.max(0, toCents(row.amount) ?? 0));
  }
  return map;
}

export async function pendingAdvanceTotalCents(): Promise<number> {
  const map = await pendingAdvanceCentsByDealer();
  let total = 0;
  for (const cents of map.values()) total += cents;
  return total;
}
