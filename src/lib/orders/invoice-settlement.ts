import { prisma } from "@/lib/prisma";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import type { SettleInvoicedReceiptsResult } from "@/lib/integrations/odoo/types";
import { refreshDealerCredit } from "@/lib/credit/service";

export type DeliveredReceiptSettlement = SettleInvoicedReceiptsResult & {
  orderReference: string;
};

/**
 * After delivery documents are out: match this order's receipts to its invoice
 * and consume that amount from the customer's prepayment wallet.
 * Orders with no posted Odoo receipt are left unchanged.
 */
export async function settleDeliveredOrderReceipts(orderId: string): Promise<DeliveredReceiptSettlement | null> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: {
      reference: true,
      odooInvoiceId: true,
      odooQuotationId: true,
      dealerOrganizationId: true,
      payments: {
        where: { status: "CONFIRMED", kind: "ORDER", odooPaymentId: { not: null } },
        select: { odooPaymentId: true },
      },
    },
  });
  if (!order?.odooInvoiceId || !order.odooQuotationId) return null;
  const saleOrderId = Number(order.odooQuotationId);
  if (!Number.isFinite(saleOrderId)) return null;
  const paymentIds = order.payments
    .map((payment) => payment.odooPaymentId)
    .filter((id): id is number => id != null);
  if (paymentIds.length === 0) return null;

  const odoo = getOdooClient();
  const result = await odoo.settleInvoicedReceipts({
    invoiceId: order.odooInvoiceId,
    paymentIds,
    saleOrderId,
  });
  await refreshDealerCredit(order.dealerOrganizationId).catch(() => undefined);
  return { ...result, orderReference: order.reference };
}
