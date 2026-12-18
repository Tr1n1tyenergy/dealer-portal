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
  /** Trinity custom sale.order.approval_status when available. */
  approvalStatus?: string | null;
  lines: OdooOrderLineInput[];
  model?: string;
};

/** Draft quotation line update — preserves frozen unit prices from TRI. */
export type UpdateDraftQuotationInput = {
  saleOrderId: number;
  lines: Array<{
    product: FuelProductKind;
    odooProductId?: number | null;
    quantityLitres: number;
    unitPrice: number;
  }>;
  trucks?: QuotationTruckInput[];
  /**
   * Optional loading-warehouse override (LOADING_WAREHOUSES key).
   * When set, writes sale.order warehouse_id + source_location_id so booking
   * / depot routing use the new terminal.
   */
  warehouseKey?: string | null;
};

export type PartnerPrepaymentCredit = {
  partnerId: number;
  /** res.partner.prepayment_available_balance — verified read from Odoo. */
  prepaymentAvailable: string;
  prepaymentReserved: string;
  creditAvailable: string;
  verifiedAt: string;
  /** Cross-order allocation/reservation API is not yet verified for TRI writes. */
  /** True when TRI may create credit.prepayment.ledger reservation rows. */
  allocationSupported: boolean;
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

export type SettleInvoicedReceiptsInput = {
  invoiceId: number;
  paymentIds: number[];
  saleOrderId: number;
};

export type SettleInvoicedReceiptsResult = {
  /** How much of these receipts is now matched to the invoice. */
  matched: number;
  /** Wallet consumption written on this call. */
  consumed: number;
  invoiceResidual: number;
  walletAvailable: number;
};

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
  /** Update quantities/prices/trucks on an editable draft quotation. Does not HOD-approve. */
  updateDraftQuotation(input: UpdateDraftQuotationInput): Promise<OdooQuotation>;
  /** Read partner prepayment/credit balances. */
  getPartnerPrepaymentCredit(partnerId: number): Promise<PartnerPrepaymentCredit | null>;
  /** Batch-read partner prepayment/credit balances (one Odoo round-trip). */
  getPartnersPrepaymentCredit(partnerIds: number[]): Promise<Map<number, PartnerPrepaymentCredit>>;
  /** Create a posted prepayment ledger reservation (cross-order credit). Optional on older mocks. */
  createPrepaymentReservation?(input: {
    partnerId: number;
    amount: number;
    saleOrderId: number;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }>;
  releasePrepaymentReservation?(input: {
    partnerId: number;
    amount: number;
    saleOrderId?: number | null;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }>;
  listPartnerPrepaymentLedger?(
    partnerId: number,
    limit?: number
  ): Promise<
    Array<{
      id: number;
      name: string;
      transactionType: string;
      amount: number;
      signedAmount: number;
      balanceAfter: number;
      saleOrderId: number | null;
      paymentId: number | null;
      sourceRef: string | null;
      date: string | null;
      state: string;
    }>
  >;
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
   * Does not auto HOD-approve — quotation must already be hod_approved+.
   */
  bookFuelOrder(saleOrderId: number): Promise<BookedFuelOrder>;
  /**
   * After depot KPC submission: Is Depot + Vol @20 + BOL, HOD approve, validate,
   * gate pass, invoice, eTIMS.
   */
  processKpcDelivery(input: ProcessKpcDeliveryInput): Promise<PaidOrderFulfillment>;
  /**
   * Match this order's posted receipts to its invoice on Debtors, then consume
   * that matched amount from the prepayment wallet. Idempotent.
   */
  settleInvoicedReceipts(input: SettleInvoicedReceiptsInput): Promise<SettleInvoicedReceiptsResult>;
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
