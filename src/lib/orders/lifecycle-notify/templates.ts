import { escapeHtml } from "@/lib/email";
import { headlineForEvent, subjectForEvent } from "./event-map";
import type { LifecyclePayload, OrderLifecycleEventType, RecipientKind } from "./types";

const BLUE = "#3551A5";
const YELLOW = "#FFCC00";
const NAVY = "#0A235B";

function appBaseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function orderUrls(orderId: string): { staff: string; dealer: string } {
  const base = appBaseUrl();
  return {
    staff: `${base}/intelligence/retail/orders/${orderId}`,
    dealer: `${base}/dealer/orders/${orderId}`,
  };
}

function nextStepCopy(type: OrderLifecycleEventType, forDealer: boolean): string {
  const dealer: Partial<Record<OrderLifecycleEventType, string>> = {
    ORDER_SUBMITTED: "We are preparing your quotation and pro forma invoice.",
    QUOTATION_READY: "Your pro forma invoice will follow shortly.",
    ORDER_AMENDED: "Your order quantities or transport details were updated. Review the revised PFI before paying.",
    PFI_ISSUED: "Please submit payment confirmation from your dealer portal.",
    AWAITING_PAYMENT: "Submit payment confirmation when funds have been sent.",
    PAYMENT_CONFIRMATION_SUBMITTED: "Finance will verify your payment confirmation.",
    PAYMENT_CONFIRMED: "Thank you. Your payment has been recorded.",
    PAYMENT_REJECTED: "Please review the note and resubmit payment details if needed.",
    ADVANCE_PAYMENT_SUBMITTED: "Trinity will verify this transfer before it becomes available credit.",
    ADVANCE_PAYMENT_RECEIPTED: "The funds are now eligible customer credit for future orders.",
    ADVANCE_PAYMENT_REJECTED: "This transfer was not receipted. Available credit is unchanged.",
    ORDER_PARTIALLY_FUNDED: "A balance remains. Submit another payment confirmation when ready.",
    ORDER_FULLY_FUNDED: "Your order is fully funded and will proceed to booking.",
    ORDER_BOOKED: "Loading documents are being prepared for the depot.",
    DEPOT_DOCS_RECEIVED: "The depot will load your order.",
    IN_TRANSIT: "Your truck is on the way to the station.",
    TRUCK_RELEASED: "A truck for this order has been released from the depot.",
    DELIVERED: "Please confirm stock receipt if you have not already.",
  };
  const staff: Partial<Record<OrderLifecycleEventType, string>> = {
    ORDER_SUBMITTED: "Quotation sync and PFI issuance will follow automatically.",
    ORDER_AMENDED: "Review the revised PFI and financial position on the order page.",
    ODOO_SYNC_FAILED: "Retry sync from the order page if needed.",
    PAYMENT_CONFIRMATION_SUBMITTED: "Review and confirm or flag the payment in TRI.",
    ADVANCE_PAYMENT_SUBMITTED: "Review the advance payment under Customer Credit.",
    ADVANCE_PAYMENT_RECEIPTED: "Available credit was refreshed from Odoo. No order was created.",
    ADVANCE_PAYMENT_REJECTED: "The advance payment was not receipted.",
    PAYMENT_REJECTED: "Dealer may resubmit after correction.",
    ORDER_FULLY_FUNDED: "Booking and KRA documents will proceed automatically when ready.",
    DEPOT_DOCS_RECEIVED: "Depot can start loading.",
    IN_TRANSIT: "Station can receipt stock on arrival.",
    DELIVERED: "Order delivery is complete.",
  };
  return (forDealer ? dealer[type] : staff[type]) ?? "Open the order for the latest details.";
}

export function renderLifecycleEmail(input: {
  type: OrderLifecycleEventType;
  orderId: string | null;
  payload: LifecyclePayload;
  kind: RecipientKind;
}): { subject: string; html: string; templateKey: string } {
  const forDealer = input.kind === "DEALER";
  const advance = input.type.startsWith("ADVANCE_PAYMENT_");
  const urls = input.orderId ? orderUrls(input.orderId) : null;
  const base = appBaseUrl();
  const orderUrl = advance
    ? forDealer
      ? `${base}/dealer/credit`
      : `${base}/intelligence/retail/customer-credit?tab=advance`
    : forDealer
      ? urls?.dealer ?? `${base}/dealer/dashboard`
      : urls?.staff ?? `${base}/intelligence/retail/orders`;
  const subject = subjectForEvent(input.type, input.payload.orderReference);
  const headline = headlineForEvent(input.type);
  const p = input.payload;

  const rows: [string, string][] = [
    [advance ? "Advance payment" : "Order", p.orderReference],
    ["Dealer", p.dealerName],
    ["Station", p.stationName],
  ];
  if (p.depotName) rows.push(["Depot", p.depotName]);
  if (p.pmsLitres != null || p.agoLitres != null) {
    const bits = [
      p.pmsLitres ? `${p.pmsLitres.toLocaleString("en-US")} L PMS` : null,
      p.agoLitres ? `${p.agoLitres.toLocaleString("en-US")} L AGO` : null,
    ].filter(Boolean);
    if (bits.length) rows.push(["Fuel", bits.join(" · ")]);
  }
  if (p.amountDue) rows.push(["PFI / amount due", `KES ${p.amountDue}`]);
  if (p.paymentAmount) rows.push(["Payment amount", `KES ${p.paymentAmount}`]);
  if (p.bankReference) rows.push(["Bank reference", p.bankReference]);
  if (p.paymentMethod) rows.push(["Method", p.paymentMethod]);
  if (!forDealer && p.confirmedTotal) rows.push(["Confirmed total", `KES ${p.confirmedTotal}`]);
  if (!forDealer && p.waitingTotal) rows.push(["Waiting", `KES ${p.waitingTotal}`]);
  if (p.balanceRemaining) rows.push(["Balance remaining", `KES ${p.balanceRemaining}`]);
  if (p.odooQuotationNumber) rows.push(["Odoo quotation", p.odooQuotationNumber]);
  if (!forDealer && p.odooPaymentName) rows.push(["Odoo payment", p.odooPaymentName]);
  if (p.driverName) rows.push(["Driver", p.driverName]);
  if (p.truckPlate) rows.push(["Truck", p.truckPlate]);
  if (p.fromLabel && p.toLabel) {
    rows.push(["Previous status", p.fromLabel]);
    rows.push(["Updated status", p.toLabel]);
  } else if (p.toLabel) {
    rows.push(["Status", p.toLabel]);
  }
  if (p.note && (!forDealer || input.type !== "PAYMENT_REJECTED" || Boolean(p.note))) {
    // Dealers get a sanitized note only for payment rejection / actionable events — still escape.
    if (
      !forDealer ||
      ["PAYMENT_REJECTED", "PAYMENT_CONFIRMATION_SUBMITTED", "ORDER_PARTIALLY_FUNDED", "ADVANCE_PAYMENT_REJECTED"].includes(
        input.type
      )
    ) {
      rows.push(["Note", p.note]);
    }
  }
  rows.push(["When", new Date(p.occurredAt).toLocaleString("en-GB", { timeZone: "Africa/Nairobi" })]);

  const who = advance
    ? "advance payment"
    : forDealer
      ? "your order"
      : `order for ${p.dealerName}`;
  const next = nextStepCopy(input.type, forDealer);
  const cell = "padding:6px 16px 6px 0;color:#334155;vertical-align:top";

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F7FA;padding:32px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;padding:32px;border:1px solid rgba(0,0,0,0.06)">
      <div style="font-size:12px;letter-spacing:0.08em;color:${YELLOW};font-weight:700;text-transform:uppercase">Trinity Retail Intelligence</div>
      <div style="height:4px;width:56px;background:${BLUE};margin:12px 0 8px;border-radius:2px"></div>
      <h1 style="color:${NAVY};font-size:22px;margin:8px 0 12px">${escapeHtml(headline)}</h1>
      <p style="color:#334155;line-height:1.6;margin:0 0 16px">
        An update on ${escapeHtml(who)} <strong>${escapeHtml(p.orderReference)}</strong>.
      </p>
      <table style="border-collapse:collapse;font-size:15px;margin:0 0 20px;width:100%">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="${cell};color:#64748b;width:42%">${escapeHtml(k)}</td><td style="${cell};font-weight:700">${escapeHtml(v)}</td></tr>`
          )
          .join("")}
      </table>
      <p style="color:#475569;line-height:1.55;margin:0 0 20px"><strong>What happens next:</strong> ${escapeHtml(next)}</p>
      <a href="${escapeHtml(orderUrl)}" style="display:inline-block;background:${YELLOW};color:${NAVY};text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">${
        advance ? (forDealer ? "View credit" : "Open advance payments") : forDealer ? "View order" : "Open order"
      }</a>
      <p style="color:#94a3b8;font-size:12px;margin:24px 0 0">Trinity Energy · Retail Intelligence</p>
    </div>
  </div>`;

  return {
    subject,
    html,
    templateKey: `lifecycle.${input.type}.${input.kind.toLowerCase()}`,
  };
}
