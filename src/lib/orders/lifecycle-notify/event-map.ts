import type { DealerOrderStatus } from "@prisma/client";
import type { OrderLifecycleEventType } from "./types";

/** Map a persisted order status hop to a lifecycle email event type. */
export function eventTypeForStatus(to: DealerOrderStatus | string): OrderLifecycleEventType {
  const map: Record<string, OrderLifecycleEventType> = {
    SUBMITTED: "ORDER_SUBMITTED",
    ODOO_SYNC_PENDING: "ODOO_SYNC_PENDING",
    QUOTATION_READY: "QUOTATION_READY",
    ODOO_SYNC_FAILED: "ODOO_SYNC_FAILED",
    PFI_PENDING: "PFI_PENDING",
    PFI_ISSUED: "PFI_ISSUED",
    AWAITING_PAYMENT: "AWAITING_PAYMENT",
    PAYMENT_SUBMITTED: "PAYMENT_SUBMITTED",
    PAYMENT_VERIFICATION: "PAYMENT_VERIFICATION",
    PAYMENT_CONFIRMED: "ORDER_FULLY_FUNDED",
    PAYMENT_EXCEPTION: "PAYMENT_REJECTED",
    ORDER_BOOKED: "ORDER_BOOKED",
    WAITING_KRA_INVOICE: "WAITING_KRA_INVOICE",
    KRA_INVOICE_RECEIVED: "KRA_INVOICE_RECEIVED",
    DEPOT_DOCS_RECEIVED: "DEPOT_DOCS_RECEIVED",
    LOADING: "LOADING",
    LOADED: "LOADED",
    DISPATCHED: "DISPATCHED",
    IN_TRANSIT: "IN_TRANSIT",
    DELIVERED: "DELIVERED",
    CLOSED: "CLOSED",
    CANCELLED: "ORDER_CANCELLED",
    REJECTED: "ORDER_REJECTED",
    REQUIRES_AMENDMENT: "ORDER_AMENDED",
    STOCK_EXCEPTION: "STOCK_EXCEPTION",
    DELIVERY_EXCEPTION: "DELIVERY_EXCEPTION",
  };
  return map[to] ?? "ORDER_SUBMITTED";
}

export function subjectForEvent(type: OrderLifecycleEventType, orderReference: string): string {
  const titles: Record<OrderLifecycleEventType, string> = {
    ORDER_SUBMITTED: "New Order Received",
    ODOO_SYNC_PENDING: "Order Syncing to Odoo",
    QUOTATION_READY: "Quotation Created",
    ODOO_SYNC_FAILED: "Quotation Sync Failed",
    PFI_PENDING: "Pro Forma Invoice Pending",
    PFI_ISSUED: "Pro Forma Invoice Issued",
    AWAITING_PAYMENT: "Awaiting Payment",
    PAYMENT_CONFIRMATION_SUBMITTED: "Payment Confirmation Received",
    PAYMENT_SUBMITTED: "Payment Submitted",
    PAYMENT_VERIFICATION: "Payment Under Verification",
    PAYMENT_CONFIRMED: "Payment Verified",
    PAYMENT_REJECTED: "Payment Needs Review",
    ORDER_PARTIALLY_FUNDED: "Order Partially Funded",
    ORDER_FULLY_FUNDED: "Order Fully Funded",
    ORDER_BOOKED: "Order Booked Successfully",
    WAITING_KRA_INVOICE: "Invoice Sent to KRA",
    KRA_INVOICE_RECEIVED: "KRA Invoice Received",
    DEPOT_DOCS_RECEIVED: "Loading Documents Available",
    LOADING: "Loading Started",
    LOADED: "Loading Completed",
    DISPATCHED: "Truck Dispatched",
    IN_TRANSIT: "Truck Released — Order On the Way",
    TRUCK_RELEASED: "Truck Released",
    DELIVERED: "Order Delivered Successfully",
    CLOSED: "Order Closed",
    ORDER_CANCELLED: "Order Cancelled",
    ORDER_REJECTED: "Order Rejected",
    ORDER_AMENDED: "Order Updated",
    STOCK_EXCEPTION: "Stock Exception",
    DELIVERY_EXCEPTION: "Delivery Exception",
    ADVANCE_PAYMENT_SUBMITTED: "Advance Payment Submitted",
    ADVANCE_PAYMENT_RECEIPTED: "Advance Payment Receipted",
    ADVANCE_PAYMENT_REJECTED: "Advance Payment Needs Review",
  };
  return `TRI | ${titles[type]} | ${orderReference}`;
}

export function headlineForEvent(type: OrderLifecycleEventType): string {
  return subjectForEvent(type, "").replace(/^TRI \| /, "").replace(/ \| $/, "");
}
