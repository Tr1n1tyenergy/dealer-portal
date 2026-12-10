import type { DealerOrderStatus } from "@prisma/client";

export type DepotOrdersTrackerState = "done" | "active" | "pending";

export type DepotOrdersTrackerStep = {
  key: string;
  label: string;
  state: DepotOrdersTrackerState;
};

export type DepotDetailTrackerStep = DepotOrdersTrackerStep & {
  /** Completion / progress timestamp when known from order history. */
  at: Date | null;
};

/**
 * Compact 5-stage tracker for the depot Orders list preview.
 * Maps existing lifecycle statuses onto the mockup stages without changing backend rules.
 */
export function depotOrdersTrackerSteps(status: DealerOrderStatus): DepotOrdersTrackerStep[] {
  const stages = [
    { key: "order", label: "Order" },
    { key: "quotation", label: "Quotation & PFI" },
    { key: "loading", label: "Loading (At Depot)" },
    { key: "transit", label: "On the Way" },
    { key: "delivered", label: "Delivered" },
  ] as const;

  let current = 0;
  switch (status) {
    case "DRAFT":
      current = 0;
      break;
    case "SUBMITTED":
    case "REQUIRES_AMENDMENT":
    case "ODOO_SYNC_PENDING":
    case "ODOO_SYNC_FAILED":
    case "QUOTATION_CREATING":
    case "QUOTATION_READY":
    case "PFI_PENDING":
      current = 1;
      break;
    case "PFI_ISSUED":
    case "AWAITING_PAYMENT":
    case "PAYMENT_SUBMITTED":
    case "PAYMENT_VERIFICATION":
    case "PAYMENT_EXCEPTION":
      current = 1;
      break;
    case "PAYMENT_CONFIRMED":
    case "ORDER_BOOKED":
    case "WAITING_KRA_INVOICE":
    case "KRA_INVOICE_RECEIVED":
    case "DEPOT_DOCS_RECEIVED":
    case "RELEASED_TO_DEPOT":
    case "LOADING":
    case "LOADED":
    case "STOCK_EXCEPTION":
      current = 2;
      break;
    case "DISPATCHED":
    case "IN_TRANSIT":
    case "DELIVERY_EXCEPTION":
      current = 3;
      break;
    case "DELIVERED":
    case "CLOSED":
      current = 5; // all done
      break;
    case "CANCELLED":
    case "REJECTED":
      current = 0;
      break;
    default:
      current = 0;
  }

  return stages.map((stage, index) => {
    let state: DepotOrdersTrackerState = "pending";
    if (current >= stages.length) state = "done";
    else if (index < current) state = "done";
    else if (index === current) state = "active";
    return { key: stage.key, label: stage.label, state };
  });
}

/**
 * Detail-page tracker for a single depot order (Documents → Loading → On the Way → Delivered),
 * with optional history timestamps for the progress notes.
 *
 * Once depot documents have arrived (`DEPOT_DOCS_RECEIVED` and loading statuses), "Documents at
 * depot" is completed and Loading is active. Loading completes only when the truck is released
 * (order moves to On the Way / `IN_TRANSIT`).
 */
export function depotDetailTrackerSteps(
  status: DealerOrderStatus,
  times: {
    bookedAt: Date | null;
    loadingAt: Date | null;
    transitAt: Date | null;
    deliveredAt: Date | null;
  }
): DepotDetailTrackerStep[] {
  const stages = [
    { key: "booked", label: "Documents at depot", at: times.bookedAt },
    {
      key: "loading",
      // While awaiting/processing KPC, stage 2 is "Delivery processing"; after success it is "Loading".
      label: status === "DEPOT_DOCS_RECEIVED" ? "Delivery processing" : "Loading",
      at: times.loadingAt ?? (status === "DEPOT_DOCS_RECEIVED" ? null : times.bookedAt),
    },
    { key: "transit", label: "On the Way", at: times.transitAt },
    { key: "delivered", label: "Delivered", at: times.deliveredAt },
  ] as const;

  let current = -1;
  switch (status) {
    // Booked / invoicing — documents not yet confirmed at the depot
    case "PAYMENT_CONFIRMED":
    case "ORDER_BOOKED":
    case "WAITING_KRA_INVOICE":
    case "KRA_INVOICE_RECEIVED":
      current = 0;
      break;
    // Docs at depot — awaiting KPC or physically loading (until truck release)
    case "DEPOT_DOCS_RECEIVED":
    case "RELEASED_TO_DEPOT":
    case "LOADING":
    case "LOADED":
    case "STOCK_EXCEPTION":
      current = 1;
      break;
    // Truck released — loading done; on the way
    case "DISPATCHED":
    case "IN_TRANSIT":
    case "DELIVERY_EXCEPTION":
      current = 2;
      break;
    case "DELIVERED":
    case "CLOSED":
      current = stages.length;
      break;
    default:
      current = -1;
  }

  return stages.map((stage, index) => {
    let state: DepotOrdersTrackerState = "pending";
    if (current >= stages.length) state = "done";
    else if (index < current) state = "done";
    else if (index === current) state = "active";
    return { key: stage.key, label: stage.label, state, at: stage.at };
  });
}
