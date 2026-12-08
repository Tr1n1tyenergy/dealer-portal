import { NextResponse } from "next/server";
import { jsonError, requireSessionApi } from "@/lib/api-auth";
import { orderIsBooked } from "@/lib/orders/booked-docs";
import { renderQuotationPdf } from "@/lib/orders/booked-docs-pdf";
import { canOpenPfi } from "@/lib/orders/pfi-access";
import { prisma } from "@/lib/prisma";
import { stationDisplayName } from "@/lib/stations/display";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Sales quotation PDF — available to the order's dealer (and staff) once the order is booked. */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireSessionApi();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const order = await prisma.dealerOrder.findUnique({
    where: { id },
    include: {
      lines: true,
      station: { select: { name: true, tradingName: true } },
      dealerOrganization: { select: { name: true } },
      proforma: { select: { amount: true } },
    },
  });
  if (!order || !canOpenPfi(auth.session.user, order.dealerOrganizationId) || !orderIsBooked(order.status)) {
    return jsonError("Not found", 404);
  }

  const pdf = await renderQuotationPdf({
    reference: order.reference,
    quotationNumber: order.odooQuotationNumber,
    dealerName: order.dealerOrganization.name,
    stationName: stationDisplayName(order.station),
    orderedAt: order.createdAt,
    amountDue: order.proforma?.amount ?? order.amountDue ?? "0",
    lines: order.lines.map((line) => ({
      product: line.product,
      quantityLitres: line.quantityLitres,
      unitPriceExVat: line.unitPriceExVat,
    })),
  });
  const name = (order.odooQuotationNumber ?? order.reference).replace(/[^A-Za-z0-9._-]/g, "_");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Quotation-${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
