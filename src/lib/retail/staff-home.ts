import type { DealerOrderStatus, PaymentMethod, PaymentState } from "@prisma/client";
import type { StaffHomeTask } from "@/components/staff/staff-home-dashboard";
import { bankAccountByNumber } from "@/lib/orders/payments";
import { NAIROBI_OFFSET_MS, nairobiMonthStart, nairobiParts } from "@/lib/time/nairobi";

/** Active / non-terminal order statuses for “Ongoing Orders”. */
export const ONGOING_ORDER_STATUSES: DealerOrderStatus[] = [
  "SUBMITTED",
  "ODOO_SYNC_PENDING",
  "QUOTATION_CREATING",
  "QUOTATION_READY",
  "PFI_PENDING",
  "PFI_ISSUED",
  "AWAITING_PAYMENT",
  "PAYMENT_SUBMITTED",
  "PAYMENT_VERIFICATION",
  "PAYMENT_CONFIRMED",
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
  "DISPATCHED",
  "IN_TRANSIT",
];

export const IN_TRANSIT_STATUSES: DealerOrderStatus[] = ["DISPATCHED", "IN_TRANSIT"];

export const WAITING_PAYMENT_STATUSES: DealerOrderStatus[] = ["PFI_ISSUED", "AWAITING_PAYMENT"];

export const PAYMENT_REVIEW_STATUSES: DealerOrderStatus[] = [
  "PAYMENT_SUBMITTED",
  "PAYMENT_VERIFICATION",
];

/** Instant for 00:00 Africa/Nairobi on Y-M-D. */
export function nairobiDayStart(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - NAIROBI_OFFSET_MS);
}

/** Start of “today” in Nairobi as a UTC Date. */
export function nairobiTodayStart(at: Date = new Date()): Date {
  const { year, month, day } = nairobiParts(at);
  return nairobiDayStart(year, month, day);
}

/** Yesterday 00:00 Nairobi (reporting day dealers should have closed). */
export function nairobiYesterdayStart(at: Date = new Date()): Date {
  return new Date(nairobiTodayStart(at).getTime() - 24 * 60 * 60 * 1000);
}

/**
 * Next EPRA price change: 15th of the month at 00:00 Africa/Nairobi.
 * Temporary tables roll on the 15th (see epra-temp-prices.ts).
 */
export function nextEpraEffectiveAt(at: Date = new Date()): Date {
  const { year, month, day } = nairobiParts(at);
  if (day < 15) return nairobiDayStart(year, month, 15);
  // After/on the 15th → next month’s 15th
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  return nairobiDayStart(next.year, next.month, 15);
}

export function greetingForHour(hour: number): "Good morning" | "Good afternoon" | "Good evening" {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function formatKes(amount: number): string {
  return `KES ${amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatLitres(n: number): string {
  return `${Math.round(n).toLocaleString("en-KE")} L`;
}

export function formatWaitDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  if (days > 0) return `${days} day${days === 1 ? "" : "s"} ${hours} h`;
  if (hours > 0) return `${hours} h`;
  const mins = Math.max(1, totalMin);
  return `${mins} min`;
}

export function relativeTimeLabel(at: Date, now: Date = new Date()): string {
  const delta = Math.max(0, now.getTime() - at.getTime());
  const mins = Math.floor(delta / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export function thisMonthBounds(at: Date = new Date()) {
  const start = nairobiMonthStart(at);
  const end = nairobiMonthStart(at, 1);
  return { start, end };
}

export type ConfirmedPayment = { status: PaymentState; amount: string; paymentDate: Date | null; createdAt: Date };

/** Sum confirmed payments whose paymentDate (else createdAt) falls on Nairobi “today”. */
export function sumPaymentsToday(rows: ConfirmedPayment[], todayStart: Date, tomorrowStart: Date) {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    if (row.status !== "CONFIRMED") continue;
    const when = row.paymentDate ?? row.createdAt;
    if (when >= todayStart && when < tomorrowStart) {
      const n = Number(row.amount);
      if (Number.isFinite(n)) {
        total += n;
        count += 1;
      }
    }
  }
  return { total, count };
}

export type WaitingPayment = {
  amount: string;
  method: PaymentMethod;
  bankAccountNumber: string | null;
  odooState: string | null;
  odooError: string | null;
  createdAt: Date;
};

export type WaitingPaymentOrder = {
  id: string;
  reference: string;
  dealerName: string;
  payments: WaitingPayment[];
};

/** Standalone advance waiting for the same receipt review as an order payment. */
export type WaitingAdvancePayment = WaitingPayment & {
  id: string;
  reference: string;
  dealerName: string;
};

const shortKes = (amount: string) =>
  `KES ${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "Equity", "KCB": the bank a manual payment went to, short. */
export function bankShort(accountNumber: string | null) {
  const word = bankAccountByNumber(accountNumber)?.bank.split(" ")[0] ?? "bank";
  return word.length > 3 ? word[0] + word.slice(1).toLowerCase() : word;
}

function paymentPhrase(payment: WaitingPayment) {
  return payment.method === "MANUAL"
    ? `${shortKes(payment.amount)} manual (${bankShort(payment.bankAccountNumber)})`
    : `${shortKes(payment.amount)} by M-PESA`;
}

function odooFollowUp(payments: WaitingPayment[]) {
  const manual = payments.filter((p) => p.method === "MANUAL");
  if (manual.some((p) => p.odooState === "draft")) return "Draft in Odoo";
  if (manual.some((p) => p.odooState == null && p.bankAccountNumber)) return "Not in Odoo yet";
  return null;
}

/**
 * Needs Action: one row per order with payments waiting, plus one row per
 * standalone advance waiting for receipt. Newest first, at most five.
 */
export function paymentTasks(orders: WaitingPaymentOrder[], advances: WaitingAdvancePayment[] = []): StaffHomeTask[] {
  const rows: { at: number; task: StaffHomeTask }[] = [];

  for (const order of orders) {
    if (order.payments.length === 0) continue;
    const parts = order.payments.map(paymentPhrase);
    const followUp = odooFollowUp(order.payments);
    if (followUp) parts.push(followUp);
    const odooError = order.payments.some((p) => p.odooError);
    rows.push({
      at: Math.max(...order.payments.map((p) => p.createdAt.getTime())),
      task: {
        key: `pay-${order.id}`,
        title: `${order.reference} · ${order.dealerName}`,
        description: parts.join(" · "),
        badge: odooError ? "Odoo error" : `${order.payments.length} waiting`,
        badgeTone: odooError ? "overdue" : "pending",
        actionLabel: "Review →",
        actionHref: `/intelligence/retail/orders/${order.id}/payment`,
        actionVariant: "yellow",
        icon: "coins",
      },
    });
  }

  for (const advance of advances) {
    const parts = [paymentPhrase(advance), "Advance"];
    const followUp = odooFollowUp([advance]);
    if (followUp) parts.push(followUp);
    rows.push({
      at: advance.createdAt.getTime(),
      task: {
        key: `adv-${advance.id}`,
        title: `${advance.reference} · ${advance.dealerName}`,
        description: parts.join(" · "),
        badge: advance.odooError ? "Odoo error" : "1 waiting",
        badgeTone: advance.odooError ? "overdue" : "pending",
        actionLabel: "Review →",
        actionHref: `/intelligence/retail/customer-credit/advances/${advance.id}`,
        actionVariant: "yellow",
        icon: "coins",
      },
    });
  }

  return rows
    .sort((a, b) => b.at - a.at)
    .slice(0, 5)
    .map((row) => row.task);
}

/** Staff home activity for a confirmed payment. Advances have no order. */
export function confirmedPaymentActivity(payment: {
  id: string;
  reference: string | null;
  createdAt: Date;
  order: { reference: string; dealerOrganization: { name: string } } | null;
  dealerOrganization: { name: string } | null;
}): { id: string; at: Date; text: string; href: string } {
  const dealer = payment.order?.dealerOrganization?.name ?? payment.dealerOrganization?.name ?? "A dealer";
  if (!payment.order) {
    const ref = payment.reference ?? "a credit payment";
    return {
      id: `pay-${payment.id}`,
      at: payment.createdAt,
      text: `${dealer} has just paid an advance (${ref})`,
      href: `/intelligence/retail/customer-credit/advances/${payment.id}`,
    };
  }
  return {
    id: `pay-${payment.id}`,
    at: payment.createdAt,
    text: `${dealer} has just paid for ${payment.order.reference}`,
    href: `/intelligence/retail/orders?q=${encodeURIComponent(payment.order.reference)}`,
  };
}
