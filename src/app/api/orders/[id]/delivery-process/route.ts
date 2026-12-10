import { NextResponse } from "next/server";
import { jsonError, requireSessionApi } from "@/lib/api-auth";
import { canActOnDepotOrder } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getDeliveryProcessStatus } from "@/lib/orders/kpc-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  return NextResponse.json(
    {
      orderStatus: order.status,
      hasEtims: Boolean(order.etimsInvoiceNumber),
      process,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
