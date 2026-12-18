import type { FuelProductKind } from "./fuel-products";

export type OdooOrderLineInput = {
  /** Fuel kind — mapped to product.product via fuel-products.json / env */
  product: FuelProductKind;
  /** Optional explicit Odoo product.product id (dealer-specific variant) */
  odooProductId?: number | null;
  /** Maps to sale.order.line.product_uom_qty */
  quantityLitres: number;
  /** Maps to sale.order.line.price_unit (temporary EPRA regional until Odoo pricelists own this) */
  unitPrice?: number | null;
};

/** A truck.driver row the dealer chose. The quotation line stores the record, the contact and the capacity. */
export type QuotationTruckInput = {
  /** truck.driver id */
  odooDriverRecordId: number;
  /** res.partner id on that driver record. Omitted on the quotation line when absent. */
  odooContactId?: number | null;
  capacityLitres: number;
};

/** truck.driver, with the assigned fleet truck's capacity filled in. */
export type OdooDriverRecord = {
  id: number;
  driverName: string;
  driverNo: string;
  driverEpra: string | null;
  truckPlate: string | null;
  truckEpra: string | null;
  /** truck.driver.truck_details, as stored. Not filled in from the assigned truck. */
  truckDetails: string | null;
  /** delivery.truck display name when the driver record has an assigned truck. */
  assignedTruckName: string | null;
  capacityLitres: number;
  contactId: number | null;
  contactName: string | null;
  fleetTruckId: number | null;
};

export type CreateQuotationInput = {
  /** Stable key. Retries with the same key must not create a second quotation. */
  idempotencyKey: string;
  dealerCode: string;
  dealerName: string;
  /** Odoo res.partner id for this dealer — preferred over name/code search. */
  odooPartnerId?: number | null;
  /** Odoo res.partner External ID — preferred over numeric id when present. */
  odooPartnerExternalId?: string | null;
  stationName: string;
  /** Portal station code — resolves warehouse, source location, temp EPRA price */
  stationCode?: string | null;
  /** station.station id for sale.order.station_id */
  odooStationId?: number | null;
  requestedDeliveryDate?: string | null;
  /** When the dealer placed the order. The quotation stays valid for one month from this instant. */
  orderedAt?: string | null;
  dealerReference?: string | null;
  notes?: string | null;
  lines: OdooOrderLineInput[];
  /** Driver records written onto the quotation as Driver - Truck Details lines. */
  trucks?: QuotationTruckInput[];
};

export type OdooQuotation = {
  id: string;
  number: string;
  currency: string;
  amountTotal: string;
  status: "draft" | "sent";
  lines: OdooOrderLineInput[];
  model?: string;
};

/** Thrown when booking is attempted before HOD quotation approval. */
export class QuotationApprovalRequiredError extends Error {
  readonly approvalStatus: string;
  constructor(orderName: string, approvalStatus: string) {
    super(
      `Quotation ${orderName} is “${approvalStatus}” and still needs HOD approval before booking. The order is funded; approve the quotation in Odoo (or via TRI once manual approval ships), then book.`
    );
    this.name = "QuotationApprovalRequiredError";
    this.approvalStatus = approvalStatus;
  }
}

/** A dealer's manual bank payment, as Accounts would type it into an Odoo account.payment draft. */
export type PaymentDraftInput = {
  /** Stable key (payment:<PaymentRecord id>); the mock uses it, the live client matches on the fields. */
  idempotencyKey: string;
  dealerCode: string;
  dealerName: string;
  odooPartnerId?: number | null;
  odooPartnerExternalId?: string | null;
  amount: string;
  /** YYYY-MM-DD, Nairobi */
  date: string;
  /** The dealer's bank reference (account.payment.ref) */
  reference: string;
  journalId: number;
  paymentMethodLineId: number;
  partnerBankId: number;
  /** res.currency id. Omitted means KES. */
  currencyId?: number;
  /**
   * Linked sale.order id. Trinity fuel booking treats dealers as cash customers and only
   * releases hold when advance/prepayment is visible on the quotation — set before post so
   * Odoo builds the prepayment ledger and attaches the payment to the SO.
   */
  saleOrderId?: number | null;
};

export type OdooCurrency = { id: number; code: string };

export type OdooPaymentState = { id: number; state: string };
export type OdooMpesaPayment = { id: number; amount: string; date: string; state: string; ref: string };

/** Odoo records the portal leaves notes on. */
export type OdooNoteModel = "sale.order" | "account.payment" | "stock.picking" | "account.move";
export type OdooNoteInput = { model: OdooNoteModel; resId: number; authorEmail: string | null; body: string };

export type OdooOrderDocumentKind =
  | "etims-invoice"
  | "sale-order"
  | "loading-order"
  | "gate-pass"
  | "bill-of-lading";

export type OdooOrderDocument = {
  kind: OdooOrderDocumentKind;
  fileName: string;
  bytes: Buffer;
};

/** What Odoo holds after a paid fuel order is booked, approved and invoiced. */
export type PaidOrderFulfillment = {
  approvalStatus: string;
  saleState: string;
  invoiceId: number | null;
  invoiceNumber: string | null;
  pickingId: number | null;
  etimsInvoiceNumber: string | null;
  etimsReceiptNumber: string | null;
  documents: OdooOrderDocument[];
  documentError: string | null;
};

/** Booking only: SO confirmed + OUT picking identified + operational PDFs (no validate / invoice / eTIMS). */
export type BookedFuelOrder = {
  approvalStatus: string;
  saleState: string;
  pickingId: number | null;
  documents: OdooOrderDocument[];
  documentError: string | null;
};

export type KpcDeliveryLineInput = {
  /** Odoo stock.move id when known; otherwise matched by product default_code / name. */
  moveId?: number | null;
  product: "PMS" | "AGO";
  volAt20: number;
};

export type KpcDeliveryProgressStage =
  | "UPDATE_ODOO"
  | "HOD_APPROVAL"
  | "VALIDATE"
  | "INVOICE_ETIMS"
  | "PUBLISH";

export type ProcessKpcDeliveryInput = {
  saleOrderId: number;
  pickingId?: number | null;
  lines: KpcDeliveryLineInput[];
  /** Optional — depot may process Vol @20 without attaching a Bill of Lading. */
  billOfLading?: { fileName: string; bytes: Buffer } | null;
  /** Optional hooks between Odoo steps so the depot UI can show live progress. */
  onProgress?: (stage: KpcDeliveryProgressStage) => void | Promise<void>;
};

export interface OdooClient {
  readonly mode: "mock" | "live";
  createQuotation(input: CreateQuotationInput): Promise<OdooQuotation>;
  getQuotation(quotationId: string): Promise<OdooQuotation | null>;
  createPaymentDraft(input: PaymentDraftInput): Promise<OdooPaymentState>;
  /** truck.driver rows (optionally filtered by id), with capacity from the assigned delivery.truck. */
  listDriverRecords(ids?: number[]): Promise<OdooDriverRecord[]>;
  /** Rewrites a draft with the payment the staff member just reviewed. A posted payment is left as it is. */
  writePaymentDraft(id: number, input: PaymentDraftInput): Promise<OdooPaymentState>;
  listCurrencies(): Promise<OdooCurrency[]>;
  postPayment(id: number): Promise<OdooPaymentState>;
  cancelPayment(id: number): Promise<OdooPaymentState>;
  /** A posted payment in Odoo's M-PESA journal whose reference ends with this code; null if none. */
  findMpesaPayment(code: string): Promise<OdooMpesaPayment | null>;
  /**
   * Confirm/book the fuel SO and pull loading order + sale order PDFs for the depot.
   * Does not print gate pass, validate the delivery, or generate invoices.
   */
  bookFuelOrder(saleOrderId: number): Promise<BookedFuelOrder>;
  /**
   * After depot KPC submission: Is Depot + Vol @20 + BOL, HOD approve, validate,
   * gate pass, invoice, eTIMS.
   */
  processKpcDelivery(input: ProcessKpcDeliveryInput): Promise<PaidOrderFulfillment>;
  /** Gate pass PDF for a validated (done) OUT picking — used to backfill portal docs. */
  fetchGatePassPdf(pickingId: number, orderName: string): Promise<OdooOrderDocument | null>;
  /**
   * @deprecated Prefer bookFuelOrder + processKpcDelivery. Kept for legacy resume of already-invoiced orders.
   */
  fulfillPaidOrder(saleOrderId: number): Promise<PaidOrderFulfillment>;
  /**
   * Internal note (no email to followers) on an Odoo record, authored by the Odoo user whose login or email
   * is `authorEmail` when there is one; otherwise by the portal's own Odoo login.
   */
  postNote(input: OdooNoteInput): Promise<{ messageId: number; authorMatched: boolean }>;
}
