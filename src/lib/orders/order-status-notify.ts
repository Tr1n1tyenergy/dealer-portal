/**
 * @deprecated Prefer `@/lib/orders/lifecycle-notify` for production order emails.
 * Kept for template unit tests and emergency compat scheduling.
 */
import type { DealerOrderStatus } from "@prisma/client";
import { escapeHtml } from "@/lib/email";
import {
  buildLifecyclePayload,
  emitOrderLifecycleEvent,
  eventTypeForStatus,
  lifecycleOrderInclude,
  scheduleOrderNotificationDrain,
} from "@/lib/orders/lifecycle-notify";
import { prisma } from "@/lib/prisma";

export type OrderStatusNotifyFacts = {
  orderId: string;
  orderReference: string;
  dealerName: string;
  dealerOrganizationId: string;
  from: DealerOrderStatus;
  to: DealerOrderStatus;
  note?: string | null;
};

/** Legacy HTML shape retained for unit tests. */
export function orderStatusEmail(p: {
  orderReference: string;
  dealerName: string;
  fromLabel: string;
  toLabel: string;
  note: string | null;
  orderUrl: string;
  forDealer: boolean;
}): { subject: string; html: string } {
  const who = p.forDealer ? "your order" : `order for ${p.dealerName}`;
  const rows: [string, string][] = [
    ["Order", p.orderReference],
    ["Dealer", p.dealerName],
    ["Previous status", p.fromLabel],
    ["New status", p.toLabel],
    ...(p.note ? ([["Note", p.note]] as [string, string][]) : []),
  ];
  const cell = "padding:6px 16px 6px 0;color:#334155";
  return {
    subject: `Order update: ${p.orderReference} is now ${p.toLabel}`,
    html: `
  <div style="font-family:Arial,sans-serif;background:#F5F7FA;padding:32px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;padding:32px;border:1px solid rgba(0,0,0,0.06)">
      <div style="font-size:13px;letter-spacing:0.08em;color:#ffcc00;font-weight:700;text-transform:uppercase">Trinity Retail Intelligence</div>
      <h1 style="color:#0A235B;font-size:22px;margin:16px 0 8px">Order status updated</h1>
      <p style="color:#334155;line-height:1.6;margin:0 0 16px">${escapeHtml(who.charAt(0).toUpperCase() + who.slice(1))} moved from <strong>${escapeHtml(p.fromLabel)}</strong> to <strong>${escapeHtml(p.toLabel)}</strong>.</p>
      <table style="border-collapse:collapse;font-size:15px;margin:0 0 20px">
        ${rows.map(([k, v]) => `<tr><td style="${cell};color:#64748b">${k}</td><td style="${cell};font-weight:700">${escapeHtml(v)}</td></tr>`).join("")}
      </table>
      <a href="${escapeHtml(p.orderUrl)}" style="display:inline-block;background:#ffcc00;color:#0A235B;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">${p.forDealer ? "View order" : "Open order"}</a>
    </div>
  </div>`,
  };
}

/** Compat: enqueue via the durable outbox (ignores legacy deps injection). */
export async function notifyOrderStatusChange(facts: OrderStatusNotifyFacts): Promise<void> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: facts.orderId },
    include: lifecycleOrderInclude,
  });
  if (!order) return;
  await emitOrderLifecycleEvent(prisma, {
    orderId: facts.orderId,
    type: eventTypeForStatus(facts.to),
    idempotencyKey: `status:${facts.orderId}:${facts.from}:${facts.to}:compat-${facts.note ?? "n"}`,
    source: "order-status-notify.compat",
    fromStatus: facts.from,
    toStatus: facts.to,
    payload: buildLifecyclePayload({
      order,
      from: facts.from,
      to: facts.to,
      note: facts.note ?? null,
    }),
  });
  scheduleOrderNotificationDrain();
}

export function scheduleOrderStatusNotify(facts: OrderStatusNotifyFacts): void {
  void notifyOrderStatusChange(facts).catch((error) => {
    console.error("[orders] compat status notify failed", error);
  });
}
