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
