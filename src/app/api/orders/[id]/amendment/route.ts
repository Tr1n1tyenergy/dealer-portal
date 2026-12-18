import { NextResponse } from "next/server";
import { requireInternal } from "@/lib/session";
import { canUser } from "@/lib/permissions";
import {
  getAmendmentProcessStatus,
  runAmendmentProcess,
  scheduleAmendmentRun,
} from "@/lib/orders/amendment";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Poll amendment process status; re-kick stale/failed runs. */
export async function GET(req: Request, ctx: Ctx) {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: orderId } = await ctx.params;
  const url = new URL(req.url);
  const processId = url.searchParams.get("processId") ?? undefined;
  const status = await getAmendmentProcessStatus(orderId, processId);
  if (!status) return NextResponse.json({ process: null });

  // Only re-kick queued/failed (or truly stale RUNNING). Polling every 1.5s must not
  // schedule a new run while VALIDATE/Odoo work is still in flight.
  const staleMs = 180_000;
  const updatedAt = status.updatedAt ? new Date(status.updatedAt).getTime() : 0;
  const isStaleRunning =
    status.status === "RUNNING" && status.stage !== "DONE" && Date.now() - updatedAt > staleMs;
  if (status.status === "QUEUED" || status.status === "FAILED" || isStaleRunning) {
    scheduleAmendmentRun(status.id);
  }

  return NextResponse.json(
    { process: status },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Kick a run without awaiting the full Odoo pipeline (client polls GET). */
export async function POST(req: Request, ctx: Ctx) {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "act")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: orderId } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { processId?: string };
  if (!body.processId) {
    return NextResponse.json({ error: "processId required" }, { status: 400 });
  }
  const current = await getAmendmentProcessStatus(orderId, body.processId);
  if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });
  scheduleAmendmentRun(body.processId);
  // Best-effort start in this request without blocking the HTTP response for minutes.
  void runAmendmentProcess(body.processId).catch(() => undefined);
  const status = await getAmendmentProcessStatus(orderId, body.processId);
  return NextResponse.json({ process: status }, { headers: { "Cache-Control": "no-store" } });
}
