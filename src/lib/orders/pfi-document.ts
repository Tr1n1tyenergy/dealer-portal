import { prisma } from "@/lib/prisma";
import { PFI_SIGNATORIES } from "@/lib/company/pfi-settings";
import { warehouseKeyForDepotCode } from "@/lib/depots/catalog";
import { dealerUnitPriceForStation } from "@/lib/integrations/odoo/dealer-prices";
import { fulfillmentForStation, LOADING_WAREHOUSES } from "@/lib/integrations/odoo/quotation-contract";
import { pfiTotals, PFI_VAT_RATE, type PfiLineInput } from "@/lib/orders/pfi-totals";
import type { PfiDocument } from "@/lib/orders/pfi-pdf";

/** Prefer the order's assigned depot warehouse (e.g. after amendment); else station map. */
function sourceLocationForOrder(order: {
  depot: { code: string } | null;
  station: { code: string | null };
}): string {
  const fromDepot = order.depot?.code ? warehouseKeyForDepotCode(order.depot.code) : null;
  if (fromDepot && LOADING_WAREHOUSES[fromDepot]) {
    return LOADING_WAREHOUSES[fromDepot].sourceLocation.name;
  }
  const stationCode = order.station.code ?? null;
  return (stationCode && fulfillmentForStation(stationCode)?.sourceLocationName) || "—";
}

/**
 * Gather what the PFI PDF prints, from the frozen PFI and its order. A PFI issued before prices
 * were frozen is worked out from today's price list for display only; nothing is written.
 */
export async function loadPfiDocument(
  orderId: string,
): Promise<{ document: PfiDocument; dealerOrganizationId: string } | null> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    include: { proforma: true, lines: true, station: true, dealerOrganization: true, depot: true },
  });
  if (!order?.proforma) return null;
  const pfi = order.proforma;
  const stationCode = order.station.code ?? null;

  const lines: PfiLineInput[] = await Promise.all(
    order.lines
      .filter((line) => line.product === "PMS" || line.product === "AGO")
      .map(async (line) => {
        const product = line.product as "PMS" | "AGO";
        const today = stationCode ? await dealerUnitPriceForStation(stationCode, product) : null;
        return {
          product,
          quantityLitres: line.quantityLitres,
          unitPriceExVat: line.unitPriceExVat ?? (today == null ? "0.00" : String(today)),
        };
      })
  );
  const totals = pfiTotals(lines, pfi.vatRate ?? PFI_VAT_RATE);

  const partnerId = order.station.odooPartnerId ?? order.dealerOrganization.odooPartnerId;
  return {
    dealerOrganizationId: order.dealerOrganizationId,
    document: {
      number: pfi.number,
      soDate: order.quotedAt ?? pfi.issuedAt,
      issuedAt: pfi.issuedAt,
      customerName: order.dealerOrganization.name,
      customerId: partnerId != null ? String(partnerId) : order.dealerOrganization.code,
      addressLines: [order.station.name, "Kenya"],
      sourceLocation: sourceLocationForOrder(order),
      // The frozen figures win; lines are recomputed only to list them.
      totals: pfi.subtotal && pfi.vatAmount
        ? { ...totals, subtotal: pfi.subtotal, vat: pfi.vatAmount, total: pfi.amount }
        : totals,
      preparedBy: pfi.preparedByName ?? PFI_SIGNATORIES.preparedBy,
      approvedBy: pfi.approvedByName ?? PFI_SIGNATORIES.approvedBy,
    },
  };
}
