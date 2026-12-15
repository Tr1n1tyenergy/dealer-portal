import { NextResponse } from "next/server";
import { drainOrderNotificationOutbox } from "@/lib/orders/lifecycle-notify";
import { drainOdooNotes } from "@/lib/orders/odoo-notes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  // Local/dev without a secret: allow so engineers can hit the route manually.
  if (!secret) return process.env.NODE_ENV !== "production";
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

/** Drain the order notification outbox and the Odoo note queue (Vercel Cron or Bearer CRON_SECRET). */
export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await drainOrderNotificationOutbox({ limit: 80 });
  const odooNotes = await drainOdooNotes({ limit: 80 }).catch((error) => ({ error: String(error) }));
  return NextResponse.json({ ok: true, ...result, odooNotes });
}

export async function POST(req: Request) {
  return GET(req);
}
