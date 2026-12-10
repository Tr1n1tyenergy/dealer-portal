import type { DealerOrderStatus } from "@prisma/client";

/**
 * Orders where physical loading / truck release is in play.
 * DEPOT_DOCS_RECEIVED alone means awaiting KPC — release is not eligible until LOADING
 * (legacy exception: already has eTIMS from the old all-in-one booking path).
 */
export const DEPOT_AWAITING_LOADING: DealerOrderStatus[] = [
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
];

/** Docs at depot, including pre-KPC booked orders (list/filter scope). */
export const DEPOT_BOOKED_OR_LOADING: DealerOrderStatus[] = [
  "DEPOT_DOCS_RECEIVED",
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
];

export const DEPOT_IN_TRANSIT: DealerOrderStatus[] = ["DISPATCHED", "IN_TRANSIT"];

export const DEPOT_DELIVERED: DealerOrderStatus[] = ["DELIVERED", "CLOSED"];

/** Booked / docs at depot — Needs Attention (includes awaiting KPC). */
export const DEPOT_NEEDS_ATTENTION: DealerOrderStatus[] = [
  "DEPOT_DOCS_RECEIVED",
  "RELEASED_TO_DEPOT",
  "LOADING",
  "LOADED",
];

export const DEPOT_ACTIVE_SCOPE: DealerOrderStatus[] = [
  ...DEPOT_BOOKED_OR_LOADING,
  ...DEPOT_IN_TRANSIT,
  ...DEPOT_DELIVERED,
];

export function depotStageLabel(status: DealerOrderStatus): string {
  if (status === "DEPOT_DOCS_RECEIVED") return "Booked";
  if (status === "RELEASED_TO_DEPOT" || status === "LOADING" || status === "LOADED") return "At Depot (Loading)";
  if (status === "DISPATCHED" || status === "IN_TRANSIT") return "On the Way";
  if (status === "DELIVERED" || status === "CLOSED") return "Delivered";
  return status.replaceAll("_", " ");
}

export function depotStageTone(status: DealerOrderStatus): "yellow" | "blue" | "green" | "muted" {
  if (status === "DEPOT_DOCS_RECEIVED" || status === "RELEASED_TO_DEPOT" || status === "LOADING") return "yellow";
  if (status === "LOADED") return "yellow";
  if (status === "DISPATCHED" || status === "IN_TRANSIT") return "blue";
  if (status === "DELIVERED" || status === "CLOSED") return "green";
  return "muted";
}
