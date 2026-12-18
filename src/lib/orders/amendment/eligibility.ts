import type { DealerOrderStatus } from "@prisma/client";

/** Statuses where staff may amend quantities/driver before booking. */
const AMENDABLE: DealerOrderStatus[] = [
  "SUBMITTED",
  "ODOO_SYNC_PENDING",
  "ODOO_SYNC_FAILED",
  "QUOTATION_CREATING",
  "QUOTATION_READY",
  "PFI_PENDING",
  "PFI_ISSUED",
  "AWAITING_PAYMENT",
  "PAYMENT_SUBMITTED",
  "PAYMENT_VERIFICATION",
  "PAYMENT_CONFIRMED",
  "PAYMENT_EXCEPTION",
  "REQUIRES_AMENDMENT",
  "STOCK_EXCEPTION",
];

const BOOKED_OR_LATER: DealerOrderStatus[] = [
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
];

const TERMINAL: DealerOrderStatus[] = ["CANCELLED", "REJECTED"];

/** Odoo approval states TRI may amend without reopen. */
export const EDITABLE_APPROVAL = new Set(["draft", "pending_hod", "cs_review"]);

export function isOrderAmendableStatus(status: DealerOrderStatus): boolean {
  if (TERMINAL.includes(status)) return false;
  if (BOOKED_OR_LATER.includes(status)) return false;
  return AMENDABLE.includes(status);
}

export function amendmentBlockedReason(input: {
  status: DealerOrderStatus;
  odooApprovalStatus?: string | null;
  hasQuotation: boolean;
}): string | null {
  if (TERMINAL.includes(input.status)) return "This order is closed and cannot be amended.";
  if (BOOKED_OR_LATER.includes(input.status)) {
    return "This order has already been booked and cannot be amended.";
  }
  if (!AMENDABLE.includes(input.status)) {
    return "This order is not in an amendable state.";
  }
  if (input.hasQuotation && input.odooApprovalStatus) {
    if (!EDITABLE_APPROVAL.has(input.odooApprovalStatus)) {
      return `The Odoo quotation is “${input.odooApprovalStatus}” and is not editable in TRI. Return it to draft in Odoo, or wait for the manual reopen workflow.`;
    }
  }
  return null;
}
