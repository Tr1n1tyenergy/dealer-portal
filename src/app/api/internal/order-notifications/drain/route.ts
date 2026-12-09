import { NextResponse } from "next/server";
import { drainOrderNotificationOutbox } from "@/lib/orders/lifecycle-notify";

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

/** Drain the order notification outbox (Vercel Cron or Bearer CRON_SECRET). */
export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await drainOrderNotificationOutbox({ limit: 80 });
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(req: Request) {
  return GET(req);
}
