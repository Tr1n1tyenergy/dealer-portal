import { redirect } from "next/navigation";
import { canUser } from "@/lib/permissions";
import { requireInternal } from "@/lib/session";
import {
  fetchWarehouseFuelStock,
  listStockWarehouses,
} from "@/lib/integrations/odoo/warehouse-stock";
import { StockInventoryClient } from "@/components/staff/stock-inventory-client";
/* Hero plate classes (.so-hero) live in staff-portal-hero.css via StaffPortalShell.
   Page CSS is imported from the client so Turbopack always attaches it. */

export default async function StockInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ warehouse?: string; refresh?: string }>;
}) {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "view") && !canUser(session.user, "settings", "view")) {
    redirect("/intelligence/retail");
  }

  const params = await searchParams;
  const warehouses = listStockWarehouses();
  const selected =
    warehouses.find((w) => w.key === params.warehouse)?.key ?? warehouses[0]?.key ?? "KPC_NAKURU";
  // `refresh` busts the router cache via a unique query; fetch itself is no-store live Odoo.
  void params.refresh;
  const stock = await fetchWarehouseFuelStock(selected);

  return (
    <StockInventoryClient warehouses={warehouses} selectedKey={selected} stock={stock} />
  );
}
