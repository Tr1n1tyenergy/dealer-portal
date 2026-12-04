import type { DealerOrderStatus } from "@prisma/client";

/** Statuses from Order booked onward — quotation + payment confirmation may download. */
const BOOKED_OR_LATER: ReadonlySet<DealerOrderStatus> = new Set([
  "ORDER_BOOKED",
  "WAITING_KRA_INVOICE",
  "KRA_INVOICE_RECEIVED",
  "DEPOT_DOCS_RECEIVED",
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELIVERED",
  "CLOSED",
]);

export function orderIsBooked(status: DealerOrderStatus): boolean {
  return BOOKED_OR_LATER.has(status);
}
