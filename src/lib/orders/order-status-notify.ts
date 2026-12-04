import type { DealerOrderStatus } from "@prisma/client";
import { emailDeliveryConfigured, escapeHtml, sendEmail } from "@/lib/email";
import { statusLabel } from "@/lib/orders/stages";

export type OrderStatusNotifyFacts = {
  orderId: string;
  orderReference: string;
  dealerName: string;
  dealerOrganizationId: string;
  from: DealerOrderStatus;
  to: DealerOrderStatus;
  note?: string | null;
};

type Deps = {
  send?: (message: { to: string; subject: string; html: string }) => Promise<unknown>;
  configured?: () => boolean;
  staffEmails?: () => Promise<string[]>;
  dealerEmails?: (dealerOrganizationId: string) => Promise<string[]>;
};

/** Subject + HTML for a staff or dealer recipient after an order status change. */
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

async function defaultStaffEmails(): Promise<string[]> {
  const { prisma } = await import("@/lib/prisma");
  const users = await prisma.user.findMany({
    where: { accountType: "INTERNAL", status: "ACTIVE" },
    select: { email: true },
  });
  return users.map((u) => u.email).filter(Boolean);
}

async function defaultDealerEmails(dealerOrganizationId: string): Promise<string[]> {
  const { prisma } = await import("@/lib/prisma");
  const users = await prisma.user.findMany({
    where: {
      dealerOrganizationId,
      accountType: "DEALER",
      status: "ACTIVE",
    },
    select: { email: true },
  });
  return users.map((u) => u.email).filter(Boolean);
}

function schedule(run: () => Promise<void>) {
  try {
    // Prefer Next after() so the response is not held open by Resend.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { after } = require("next/server") as typeof import("next/server");
    after(() => {
      void run();
    });
  } catch {
    void run();
  }
}

/**
 * Email every active internal staff user and every active dealer user on the order's org.
 * Best effort: never throws to the order path.
 */
export async function notifyOrderStatusChange(facts: OrderStatusNotifyFacts, deps: Deps = {}): Promise<void> {
  const send = deps.send ?? sendEmail;
  const configured = deps.configured ?? emailDeliveryConfigured;
  try {
    if (!configured()) return;
    const [staff, dealers] = await Promise.all([
      (deps.staffEmails ?? defaultStaffEmails)(),
      (deps.dealerEmails ?? defaultDealerEmails)(facts.dealerOrganizationId),
    ]);
    const base = (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const fromLabel = statusLabel(facts.from);
    const toLabel = statusLabel(facts.to);
    const note = facts.note?.trim() || null;
    const staffMessage = orderStatusEmail({
      orderReference: facts.orderReference,
      dealerName: facts.dealerName,
      fromLabel,
      toLabel,
      note,
      orderUrl: `${base}/intelligence/retail/orders/${facts.orderId}`,
      forDealer: false,
    });
    const dealerMessage = orderStatusEmail({
      orderReference: facts.orderReference,
      dealerName: facts.dealerName,
      fromLabel,
      toLabel,
      note,
      orderUrl: `${base}/dealer/orders/${facts.orderId}`,
      forDealer: true,
    });

    const seen = new Set<string>();
    let failed = 0;
    let sent = 0;
    for (const email of staff) {
      const key = email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        await send({ to: email, ...staffMessage });
        sent++;
      } catch {
        failed++;
      }
    }
    for (const email of dealers) {
      const key = email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        await send({ to: email, ...dealerMessage });
        sent++;
      } catch {
        failed++;
      }
    }
    if (failed) {
      console.error(
        `[orders] ${failed} status emails failed for ${facts.orderReference} (${facts.from} → ${facts.to}); sent ${sent}`
      );
    }
  } catch (error) {
    console.error(`[orders] could not email status change for ${facts.orderReference}`, error);
  }
}

/** Queue a status email after the order transition commits (does not block the order write). */
export function scheduleOrderStatusNotify(facts: OrderStatusNotifyFacts, deps: Deps = {}) {
  schedule(() => notifyOrderStatusChange(facts, deps));
}
