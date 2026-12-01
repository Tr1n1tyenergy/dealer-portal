import type { DealerOrderStatus, Prisma } from "@prisma/client";
import { dealerStatusLabel } from "@/lib/orders/state-machine";
import { DEALER_PAYABLE_STATUSES } from "@/lib/dealer/pay-pfi";

/** The tabs on the dealer's My Orders list (`?view=`). */
export type DealerOrderView = "all" | "payment" | "documents" | "deliveries";

const DELIVERY_STATUSES: DealerOrderStatus[] = [
  "PAYMENT_CONFIRMED",
  "ORDER_BOOKED",
  "WAITING_KRA_INVOICE",
  "KRA_INVOICE_RECEIVED",
  "DEPOT_DOCS_RECEIVED",
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELIVERY_EXCEPTION",
  "DELIVERED",
  "CLOSED",
];

export const DEALER_ORDER_VIEWS: { view: DealerOrderView; label: string; href: string }[] = [
  { view: "all", label: "All Orders", href: "/dealer/orders" },
  { view: "payment", label: "Needs Payment", href: "/dealer/orders?view=payment" },
  { view: "documents", label: "PFIs & Documents", href: "/dealer/orders?view=documents" },
  { view: "deliveries", label: "Deliveries", href: "/dealer/orders?view=deliveries" },
];

/** Reads `?view=`; anything that isn't a tab shows All. */
export function parseDealerOrderView(value: string | string[] | undefined): DealerOrderView {
  if (value === "payment" || value === "documents" || value === "deliveries") return value;
  return "all";
}

export function dealerOrderViewWhere(view: DealerOrderView): Prisma.DealerOrderWhereInput {
  switch (view) {
    case "payment":
      return { status: { in: DEALER_PAYABLE_STATUSES } };
    case "deliveries":
      return { status: { in: DELIVERY_STATUSES } };
    case "documents":
      return { proforma: { isNot: null } };
    default:
      return {};
  }
}

/** One row of the dealer's orders table. */
export type RecentOrderRow = {
  id: string;
  reference: string;
  stationName: string;
  createdAt: string;
  updatedAt: string;
  statusLabel: string;
  tone: string;
  pms: number | null;
  ago: number | null;
  hasPfi: boolean;
  /** A PFI with money still owed: the row offers Pay (Orders list only). */
  payable?: boolean;
};

function statusTone(status: DealerOrderStatus) {
  const label = dealerStatusLabel(status);
  if (label === "Completed" || label === "Delivered" || label === "Closed") return "delivered";
  if (label === "On the way" || label === "In Transit" || label === "Loading" || label === "Loaded") return "transit";
  if (label === "PFI Ready") return "pfi";
  if (label === "Awaiting Payment" || label.includes("Payment")) return "payment";
  return "processing";
}

export function toDealerOrderRow(order: {
  id: string;
  reference: string;
  status: DealerOrderStatus;
  createdAt: Date;
  updatedAt: Date;
  station: { name: string };
  lines: { product: string; quantityLitres: number }[];
  proforma: { id: string } | null;
}): RecentOrderRow {
  return {
    id: order.id,
    reference: order.reference,
    stationName: order.station.name,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    statusLabel: dealerStatusLabel(order.status),
    tone: statusTone(order.status),
    pms: order.lines.find((l) => l.product === "PMS")?.quantityLitres ?? null,
    ago: order.lines.find((l) => l.product === "AGO")?.quantityLitres ?? null,
    hasPfi: Boolean(order.proforma),
  };
}

/** The orders either side of the current one in a newest-first list. */
export function orderNeighbours(
  newestFirst: { id: string }[],
  currentId: string,
): { older: string | null; newer: string | null } {
  const index = newestFirst.findIndex((o) => o.id === currentId);
  if (index < 0) return { older: null, newer: null };
  return {
    older: newestFirst[index + 1]?.id ?? null,
    newer: index > 0 ? newestFirst[index - 1].id : null,
  };
}

/** What an empty My Orders table says, per tab (the dealer may have orders on other tabs). */
export function emptyOrdersMessage(view: DealerOrderView): string {
  switch (view) {
    case "payment":
      return "No orders need payment right now.";
    case "documents":
      return "No PFIs or documents yet.";
    case "deliveries":
      return "No orders on the way or delivered yet.";
    default:
      return "No orders match your filters.";
  }
}
