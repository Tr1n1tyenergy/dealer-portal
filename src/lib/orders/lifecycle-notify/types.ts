import type { DealerOrderStatus } from "@prisma/client";

/** Production + reserved lifecycle event types for order emails. */
export const ORDER_LIFECYCLE_EVENT_TYPES = [
  "ORDER_SUBMITTED",
  "ODOO_SYNC_PENDING",
  "QUOTATION_READY",
  "ODOO_SYNC_FAILED",
  "PFI_PENDING",
  "PFI_ISSUED",
  "AWAITING_PAYMENT",
  "PAYMENT_CONFIRMATION_SUBMITTED",
  "PAYMENT_SUBMITTED",
  "PAYMENT_VERIFICATION",
  "PAYMENT_CONFIRMED",
  "PAYMENT_REJECTED",
  "ORDER_PARTIALLY_FUNDED",
  "ORDER_FULLY_FUNDED",
  "ORDER_BOOKED",
  "WAITING_KRA_INVOICE",
  "KRA_INVOICE_RECEIVED",
  "DEPOT_DOCS_RECEIVED",
  "LOADING",
  "LOADED",
  "DISPATCHED",
  "IN_TRANSIT",
  "TRUCK_RELEASED",
  "DELIVERED",
  "CLOSED",
  // Reserved for future writers
  "ORDER_CANCELLED",
  "ORDER_REJECTED",
  "ORDER_AMENDED",
  "STOCK_EXCEPTION",
  "DELIVERY_EXCEPTION",
  "ADVANCE_PAYMENT_SUBMITTED",
  "ADVANCE_PAYMENT_RECEIPTED",
  "ADVANCE_PAYMENT_REJECTED",
] as const;

export type OrderLifecycleEventType = (typeof ORDER_LIFECYCLE_EVENT_TYPES)[number];

export type RecipientKind = "INTERNAL" | "DEALER";

export type DeliveryStatus = "QUEUED" | "PROCESSING" | "ACCEPTED" | "FAILED" | "DEAD";

export type LifecyclePayload = {
  orderReference: string;
  dealerName: string;
  stationName: string;
  depotName?: string | null;
  pmsLitres?: number;
  agoLitres?: number;
  amountDue?: string | null;
  paymentAmount?: string | null;
  bankReference?: string | null;
  paymentMethod?: string | null;
  confirmedTotal?: string | null;
  waitingTotal?: string | null;
  balanceRemaining?: string | null;
  odooQuotationNumber?: string | null;
  odooPaymentName?: string | null;
  truckPlate?: string | null;
  driverName?: string | null;
  note?: string | null;
  fromLabel?: string | null;
  toLabel?: string | null;
  actorLabel?: string | null;
  recipientWarnings?: string[];
  /** Frozen at emit time so delayed dispatch does not describe a later stage. */
  occurredAt: string;
};

export type EmitOrderLifecycleInput = {
  orderId: string;
  type: OrderLifecycleEventType;
  idempotencyKey: string;
  source: string;
  fromStatus?: DealerOrderStatus | string | null;
  toStatus?: DealerOrderStatus | string | null;
  paymentId?: string | null;
  transportId?: string | null;
  documentKind?: string | null;
  payload: LifecyclePayload;
};

export type ResolvedRecipient = {
  email: string;
  kind: RecipientKind;
};
