import { getOdooClient, odooConfigured } from "@/lib/integrations/odoo/client";
import { LiveOdooClient } from "@/lib/integrations/odoo/live-client";
import { LOADING_WAREHOUSES, type LoadingWarehouseKey } from "@/lib/integrations/odoo/quotation-contract";
import { OPERATIONAL_DEPOTS } from "@/lib/depots/catalog";

export type WarehouseStockStatus = "connected" | "mock" | "unconfigured" | "error";

export type WarehouseStockSnapshot = {
  warehouseKey: LoadingWarehouseKey;
  warehouseName: string;
  pmsLitres: number | null;
  agoLitres: number | null;
  totalLitres: number | null;
  retrievedAt: string | null;
  status: WarehouseStockStatus;
  message: string | null;
};

export function listStockWarehouses() {
  return OPERATIONAL_DEPOTS.map((d) => ({
    key: d.code as LoadingWarehouseKey,
    name: LOADING_WAREHOUSES[d.code]?.name ?? d.name,
  }));
}

export async function fetchWarehouseFuelStock(
  warehouseKey: string,
): Promise<WarehouseStockSnapshot> {
  const key = (LOADING_WAREHOUSES[warehouseKey] ? warehouseKey : "KPC_NAKURU") as LoadingWarehouseKey;
  const warehouse = LOADING_WAREHOUSES[key];
  const base = {
    warehouseKey: key,
    warehouseName: warehouse.name,
  };

  if (!odooConfigured()) {
    return {
      ...base,
      pmsLitres: null,
      agoLitres: null,
      totalLitres: null,
      retrievedAt: null,
      status: "unconfigured",
      message: "Odoo is not configured in this environment.",
    };
  }

  const client = getOdooClient();
  if (client.mode === "mock" || !(client instanceof LiveOdooClient)) {
    return {
      ...base,
      pmsLitres: null,
      agoLitres: null,
      totalLitres: null,
      retrievedAt: null,
      status: "mock",
      message: "Live Odoo stock is unavailable in mock mode.",
    };
  }

  try {
    const stock = await client.getFuelOnHandAtWarehouse(key);
    const pms = Math.round(stock.pmsLitres);
    const ago = Math.round(stock.agoLitres);
    return {
      ...base,
      pmsLitres: pms,
      agoLitres: ago,
      totalLitres: pms + ago,
      retrievedAt: stock.retrievedAt,
      status: "connected",
      message: null,
    };
  } catch (error) {
    return {
      ...base,
      pmsLitres: null,
      agoLitres: null,
      totalLitres: null,
      retrievedAt: null,
      status: "error",
      message: error instanceof Error ? error.message : "Unable to retrieve warehouse stock.",
    };
  }
}
