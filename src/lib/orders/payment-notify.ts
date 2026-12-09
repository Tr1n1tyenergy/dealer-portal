/**
 * @deprecated Prefer `@/lib/orders/lifecycle-notify`.
 * Payment submissions now emit PAYMENT_CONFIRMATION_SUBMITTED to all internal + dealer recipients.
 */
import type { PaymentMethod } from "@prisma/client";
import { escapeHtml } from "@/lib/email";
import { formatKes } from "@/lib/orders/money";
import { bankAccountByNumber } from "@/lib/orders/payments";

type EmailFacts = {
  orderReference: string;
  dealerName: string;
  amount: string;
  method: PaymentMethod;
  bankAccountNumber: string | null;
  bankReference: string | null;
  mpesaCode: string | null;
  sentAt: Date;
  reviewUrl: string;
};

const nairobiTime = (at: Date) =>
  at.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });

/** Legacy SPE HTML retained for unit tests. Production uses lifecycle-notify templates. */
export function paymentEmail(p: EmailFacts): { subject: string; html: string } {
  const amount = formatKes(p.amount);
  const mpesa = p.method !== "MANUAL";
  const account = bankAccountByNumber(p.bankAccountNumber);
  const rows: [string, string][] = [
    ["Amount", amount],
    ["Method", mpesa ? "M-PESA" : "Manual (bank)"],
    ...(mpesa
      ? ([["M-PESA code", p.mpesaCode ?? "Not recorded"]] as [string, string][])
      : ([
          [
            "Paid to",
            account ? `${account.bank} · ${account.accountNumber}` : p.bankAccountNumber ?? "Not recorded",
          ],
          ["Reference", p.bankReference ?? "Not recorded"],
        ] as [string, string][])),
    ["Sent", nairobiTime(p.sentAt)],
  ];
  const cell = "padding:6px 16px 6px 0;color:#334155";
  return {
    subject: `Payment to confirm: ${amount} from ${p.dealerName} (${p.orderReference})`,
    html: `
  <div style="font-family:Arial,sans-serif;background:#F5F7FA;padding:32px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;padding:32px;border:1px solid rgba(0,0,0,0.06)">
      <div style="font-size:13px;letter-spacing:0.08em;color:#ffcc00;font-weight:700;text-transform:uppercase">Trinity Retail Intelligence</div>
      <h1 style="color:#0A235B;font-size:22px;margin:16px 0 8px">A dealer has sent a payment</h1>
      <p style="color:#334155;line-height:1.6;margin:0 0 16px">${escapeHtml(p.dealerName)} sent a payment for order ${escapeHtml(p.orderReference)}. Please check it against the bank or M-PESA statement and confirm it in the portal.</p>
      <table style="border-collapse:collapse;font-size:15px;margin:0 0 20px">
        ${rows.map(([k, v]) => `<tr><td style="${cell};color:#64748b">${k}</td><td style="${cell};font-weight:700">${escapeHtml(v)}</td></tr>`).join("")}
      </table>
      <a href="${escapeHtml(p.reviewUrl)}" style="display:inline-block;background:#ffcc00;color:#0A235B;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Review payment</a>
    </div>
  </div>`,
  };
}

/** No-op: lifecycle outbox covers payment submission emails. */
export async function notifySalesOfPayment(_paymentId: string, _deps?: unknown): Promise<void> {
  return;
}
