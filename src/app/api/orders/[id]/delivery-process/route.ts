import { NextResponse } from "next/server";
import { jsonError, requireSessionApi } from "@/lib/api-auth";
import { canActOnDepotOrder } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getDeliveryProcessStatus, runDeliveryProcess } from "@/lib/orders/kpc-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Full KPC path (Odoo + eTIMS) can exceed the default serverless budget. */
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

/** Lean delivery-process status for depot submit-button polling. */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireSessionApi();
  if ("error" in auth) return auth.error;
  const { id: orderId } = await ctx.params;

  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: { id: true, depotId: true, status: true, etimsInvoiceNumber: true },
  });
  if (!order || !canActOnDepotOrder(auth.session.user, order.depotId)) {
    return jsonError("Not found", 404);
  }

  const process = await getDeliveryProcessStatus(orderId);

  // Safety net: if a prior worker died mid-RPC, kick a resume from the poll itself.
  if (
    process &&
    (process.status === "QUEUED" || process.status === "RUNNING" || process.status === "FAILED") &&
    !order.etimsInvoiceNumber
  ) {
    const row = await prisma.orderDeliveryProcess.findUnique({
      where: { id: process.id },
      select: { updatedAt: true, status: true },
    });
    const staleMs = Date.now() - (row?.updatedAt?.getTime() ?? 0);
    if (row && (row.status === "QUEUED" || row.status === "FAILED" || staleMs > 45_000)) {
      // Do not await the full Odoo path on GET — fire and let the next poll observe stages.
      void runDeliveryProcess(process.id);
    }
  }

  return NextResponse.json(
    {
      orderStatus: order.status,
      hasEtims: Boolean(order.etimsInvoiceNumber),
      process: await getDeliveryProcessStatus(orderId),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** Await a full (or resumed) KPC delivery worker for this order. */
export async function POST(_req: Request, ctx: Ctx) {
  const auth = await requireSessionApi();
  if ("error" in auth) return auth.error;
  const { id: orderId } = await ctx.params;

  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: { id: true, depotId: true, etimsInvoiceNumber: true },
  });
  if (!order || !canActOnDepotOrder(auth.session.user, order.depotId)) {
    return jsonError("Not found", 404);
  }
  if (order.etimsInvoiceNumber) {
    return NextResponse.json({
      orderStatus: undefined,
      hasEtims: true,
      process: await getDeliveryProcessStatus(orderId),
    });
  }

  const process = await prisma.orderDeliveryProcess.findFirst({
    where: { orderId, status: { in: ["QUEUED", "RUNNING", "FAILED"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!process) return jsonError("No delivery process to run.", 404);

  await runDeliveryProcess(process.id);
  const latest = await getDeliveryProcessStatus(orderId);
  return NextResponse.json(
    { process: latest },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
