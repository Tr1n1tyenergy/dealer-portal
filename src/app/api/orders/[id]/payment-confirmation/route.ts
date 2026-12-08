import { NextResponse } from "next/server";
import { jsonError, requireSessionApi } from "@/lib/api-auth";
import { orderIsBooked } from "@/lib/orders/booked-docs";
import { renderPaymentConfirmationPdf } from "@/lib/orders/booked-docs-pdf";
import { canOpenPfi } from "@/lib/orders/pfi-access";
import { centsToAmount, paymentTotals } from "@/lib/orders/payments";
import { prisma } from "@/lib/prisma";
import { stationDisplayName } from "@/lib/stations/display";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Payment confirmation PDF — available to the order's dealer (and staff) once the order is booked. */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireSessionApi();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const order = await prisma.dealerOrder.findUnique({
    where: { id },
    include: {
      station: { select: { name: true, tradingName: true } },
      dealerOrganization: { select: { name: true } },
      proforma: { select: { amount: true } },
      payments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order || !canOpenPfi(auth.session.user, order.dealerOrganizationId) || !orderIsBooked(order.status)) {
    return jsonError("Not found", 404);
  }

  const confirmed = order.payments.filter((payment) => payment.status === "CONFIRMED");
  if (confirmed.length === 0) return jsonError("Not found", 404);

  const totals = paymentTotals(order.proforma?.amount ?? order.amountDue, order.payments);
  const pdf = await renderPaymentConfirmationPdf({
    reference: order.reference,
    dealerName: order.dealerOrganization.name,
    stationName: stationDisplayName(order.station),
    confirmedAt: confirmed.at(-1)?.reviewedAt ?? confirmed.at(-1)?.createdAt ?? null,
    totalConfirmed: centsToAmount(totals.confirmedCents),
    payments: confirmed.map((payment) => ({
      amount: payment.amount,
      method: payment.method,
      bankReference: payment.bankReference,
      mpesaCode: payment.mpesaCode,
      confirmedAt: payment.reviewedAt ?? payment.createdAt,
    })),
  });
  const name = order.reference.replace(/[^A-Za-z0-9._-]/g, "_");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Payment-confirmation-${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
