import { NextResponse } from "next/server";
import { requireInternal } from "@/lib/session";
import { canUser } from "@/lib/permissions";
import { previewAmendment } from "@/lib/orders/amendment";
import { OrderInputError } from "@/lib/orders/order-input";
import { formatKes } from "@/lib/orders/money";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "act")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: orderId } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as {
    lines?: Array<{ product: "PMS" | "AGO"; quantityLitres: number }>;
  };
  if (!body.lines?.length) {
    return NextResponse.json({ error: "lines required" }, { status: 400 });
  }
  try {
    const preview = await previewAmendment(orderId, body.lines);
    const original = Number(preview.originalTotal ?? 0);
    const revised = Number(preview.revisedTotals.total);
    const delta = revised - original;
    return NextResponse.json({
      originalTotal: preview.originalTotal,
      revisedTotal: preview.revisedTotals.total,
      revisedSubtotal: preview.revisedTotals.subtotal,
      revisedVat: preview.revisedTotals.vat,
      delta,
      deltaLabel: formatKes(delta.toFixed(2)),
      settlement: preview.settlement,
      pms: body.lines.find((l) => l.product === "PMS")?.quantityLitres ?? 0,
      ago: body.lines.find((l) => l.product === "AGO")?.quantityLitres ?? 0,
      totalQty: body.lines.reduce((s, l) => s + Math.max(0, l.quantityLitres), 0),
    });
  } catch (error) {
    const message = error instanceof OrderInputError || error instanceof Error ? error.message : "Preview failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
