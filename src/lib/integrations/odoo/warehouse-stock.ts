import { getOdooClient, odooConfigured } from "@/lib/integrations/odoo/client";
import { LiveOdooClient } from "@/lib/integrations/odoo/live-client";
import { fulfillmentForStation, LOADING_WAREHOUSES, type LoadingWarehouseKey } from "@/lib/integrations/odoo/quotation-contract";
import { OPERATIONAL_DEPOTS } from "@/lib/depots/catalog";
import { OrderInputError } from "@/lib/orders/order-input";

export type WarehouseStockStatus = "connected" | "mock" | "unconfigured" | "error";

export type FuelStockBreakdown = {
  /** Physical on-hand (quantity). */
  totalLitres: number | null;
  /** Unreserved on-hand (available_quantity). Eligible for new dealer orders. */
  availableLitres: number | null;
  /** Reserved against transfers (reserved_quantity). */
  reservedLitres: number | null;
};

export type WarehouseStockSnapshot = {
  warehouseKey: LoadingWarehouseKey;
  warehouseName: string;
  /** @deprecated Prefer pms.totalLitres — kept for tank displays. */
  pmsLitres: number | null;
  /** @deprecated Prefer ago.totalLitres — kept for tank displays. */
  agoLitres: number | null;
  totalLitres: number | null;
  pms: FuelStockBreakdown;
  ago: FuelStockBreakdown;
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

function emptyBreakdown(): FuelStockBreakdown {
  return { totalLitres: null, availableLitres: null, reservedLitres: null };
}

function unavailableSnapshot(
  base: { warehouseKey: LoadingWarehouseKey; warehouseName: string },
  status: WarehouseStockStatus,
  message: string
): WarehouseStockSnapshot {
  return {
    ...base,
    pmsLitres: null,
    agoLitres: null,
    totalLitres: null,
    pms: emptyBreakdown(),
    ago: emptyBreakdown(),
    retrievedAt: null,
    status,
    message,
  };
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
    return unavailableSnapshot(base, "unconfigured", "Odoo is not configured in this environment.");
  }

  const client = getOdooClient();
  if (client.mode === "mock" || !(client instanceof LiveOdooClient)) {
    return unavailableSnapshot(base, "mock", "Live Odoo stock is unavailable in mock mode.");
  }

  try {
    const stock = await client.getFuelOnHandAtWarehouse(key);
    const pmsTotal = Math.round(stock.pmsLitres);
    const agoTotal = Math.round(stock.agoLitres);
    const pmsAvailable = Math.round(stock.pmsAvailableLitres);
    const agoAvailable = Math.round(stock.agoAvailableLitres);
    const pmsReserved = Math.round(stock.pmsReservedLitres);
    const agoReserved = Math.round(stock.agoReservedLitres);
    return {
      ...base,
      pmsLitres: pmsTotal,
      agoLitres: agoTotal,
      totalLitres: pmsTotal + agoTotal,
      pms: {
        totalLitres: pmsTotal,
        availableLitres: pmsAvailable,
        reservedLitres: pmsReserved,
      },
      ago: {
        totalLitres: agoTotal,
        availableLitres: agoAvailable,
        reservedLitres: agoReserved,
      },
      retrievedAt: stock.retrievedAt,
      status: "connected",
      message: null,
    };
  } catch (error) {
    return unavailableSnapshot(
      base,
      "error",
      error instanceof Error ? error.message : "Unable to retrieve warehouse stock.",
    );
  }
}

/**
 * Composition percentages for available vs reserved of total physical stock.
 * Uses unrounded ratios for bar widths; display to one decimal separately.
 */
export function availableReservedShares(total: number, available: number, reserved: number) {
  if (!Number.isFinite(total) || total <= 0) {
    return { availablePct: 0, reservedPct: 0, availableShare: 0, reservedShare: 0 };
  }
  const availableShare = Math.max(0, available) / total;
  const reservedShare = Math.max(0, reserved) / total;
  return {
    availableShare,
    reservedShare,
    availablePct: availableShare * 100,
    reservedPct: reservedShare * 100,
  };
}

function formatLitresShort(litres: number) {
  return `${Math.round(litres).toLocaleString("en-KE")} L`;
}

/**
 * Server-side gate: new dealer orders may only consume unreserved stock at the
 * station's fulfillment warehouse. Throws OrderInputError when short.
 */
export async function assertFuelAvailableForDealerOrder(params: {
  stationCode: string | null;
  lines: { product: "PMS" | "AGO"; quantityLitres: number }[];
  /** When rechecking at booking, ignore litres already reserved for this SO. */
  odooSaleOrderName?: string | null;
  /** Override station→warehouse mapping (staff amendment warehouse change). */
  warehouseKey?: LoadingWarehouseKey | string | null;
}): Promise<void> {
  if (!odooConfigured()) return;
  const client = getOdooClient();
  if (client.mode === "mock" || !(client instanceof LiveOdooClient)) return;

  const overrideKey =
    params.warehouseKey && LOADING_WAREHOUSES[params.warehouseKey]
      ? (params.warehouseKey as LoadingWarehouseKey)
      : null;
  const fulfillment = params.stationCode ? fulfillmentForStation(params.stationCode) : null;
  const warehouseKey = overrideKey ?? fulfillment?.warehouseKey ?? null;
  const warehouseName = overrideKey
    ? LOADING_WAREHOUSES[overrideKey].name
    : fulfillment?.warehouseName ?? null;
  if (!warehouseKey || !warehouseName) {
    throw new OrderInputError(
      "This station has no loading warehouse mapping, so fuel availability cannot be checked.",
    );
  }

  const needed = { PMS: 0, AGO: 0 };
  for (const line of params.lines) {
    if (line.product === "PMS" || line.product === "AGO") {
      needed[line.product] += line.quantityLitres;
    }
  }
  if (needed.PMS <= 0 && needed.AGO <= 0) return;

  const stock = await client.getFuelOnHandAtWarehouse(warehouseKey);
  let pmsAvailable = stock.pmsAvailableLitres;
  let agoAvailable = stock.agoAvailableLitres;

  if (params.odooSaleOrderName) {
    const own = await client.getSaleOrderReservedFuelLitres(params.odooSaleOrderName);
    pmsAvailable += own.pms;
    agoAvailable += own.ago;
  }

  const shortages: string[] = [];
  if (needed.PMS > 0 && needed.PMS > pmsAvailable + 1e-6) {
    shortages.push(
      `PMS: need ${formatLitresShort(needed.PMS)}, only ${formatLitresShort(pmsAvailable)} available (unreserved) at ${warehouseName}`,
    );
  }
  if (needed.AGO > 0 && needed.AGO > agoAvailable + 1e-6) {
    shortages.push(
      `AGO: need ${formatLitresShort(needed.AGO)}, only ${formatLitresShort(agoAvailable)} available (unreserved) at ${warehouseName}`,
    );
  }
  if (shortages.length) {
    throw new OrderInputError(
      `Insufficient available stock for this order. Reserved stock cannot be used. ${shortages.join("; ")}.`,
    );
  }
}
