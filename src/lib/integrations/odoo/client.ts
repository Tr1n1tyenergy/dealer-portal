import type {
  BookedFuelOrder,
  CreateQuotationInput,
  OdooClient,
  OdooCurrency,
  OdooDriverRecord,
  OdooMpesaPayment,
  OdooOrderDocument,
  OdooPaymentState,
  OdooQuotation,
  PaidOrderFulfillment,
  PartnerPrepaymentCredit,
  PaymentDraftInput,
  ProcessKpcDeliveryInput,
  SettleInvoicedReceiptsInput,
  SettleInvoicedReceiptsResult,
  OdooNoteInput,
  UpdateDraftQuotationInput,
} from "./types";
import { odooConfigured, odooEnv } from "./config";
import { LiveOdooClient } from "./live-client";
import { mockCommercialDocumentPrefix } from "@/lib/security/launch-mode";

/**
 * Development adapter.
 *
 * Live Odoo uses JSON-RPC against trinityenergykenya.odoo.com (sale.order).
 * Keep ODOO_MODE=mock for local UI work without touching production.
 * Mock document numbers are always prefixed so they cannot be mistaken for live docs.
 */
const memory = new Map<string, { quotation: OdooQuotation }>();

function hashKey(key: string) {
  let n = 0;
  for (let i = 0; i < key.length; i++) n = (n * 33 + key.charCodeAt(i)) >>> 0;
  return n;
}

const MOCK_QUOTATION_PREFIX = "mock-quot-";

const mockPayments = new Map<string, OdooPaymentState>();
let mockPaymentId = 900000;
/** Test M-PESA codes the mock "finds"; anything else is not in Odoo. */
const MOCK_MPESA: Record<string, string> = { TEST000001: "1000.00", TEST500000: "500000.00" };

/** Litres x unit price per line, each rounded to cents; a line with no price counts as 0. */
function mockAmountTotal(lines: CreateQuotationInput["lines"]): string {
  const cents = lines.reduce(
    (sum, line) => sum + Math.round(line.quantityLitres * (line.unitPrice ?? 0) * 100),
    0
  );
  return (cents / 100).toFixed(2);
}

/** Mock quotations are derived from their idempotency key; the id is mock-quot-<total>-<key>. */
function mockQuotation(idempotencyKey: string, amountTotal: string, lines: CreateQuotationInput["lines"]): OdooQuotation {
  return {
    id: `${MOCK_QUOTATION_PREFIX}${amountTotal}-${idempotencyKey}`,
    // The whole hash, so two orders don't share a number (a PFI number must be unique).
    number: `${mockCommercialDocumentPrefix()}-S${hashKey(idempotencyKey).toString(36).toUpperCase()}`,
    currency: "KES",
    amountTotal,
    status: "draft",
    approvalStatus: "draft",
    lines,
    model: "sale.order",
  };
}

export class MockOdooClient implements OdooClient {
  readonly mode = "mock" as const;

  async createQuotation(input: CreateQuotationInput): Promise<OdooQuotation> {
    const existing = memory.get(input.idempotencyKey);
    if (existing) return existing.quotation;

    const quotation = mockQuotation(input.idempotencyKey, mockAmountTotal(input.lines), input.lines);
    memory.set(input.idempotencyKey, { quotation });
    return quotation;
  }

  /** Two sample trucks, so orders can be placed on local and test servers (an order needs at least one). */
  async listDriverRecords(ids?: number[]): Promise<OdooDriverRecord[]> {
    const truck = (id: number, driverName: string, driverNo: string, truckPlate: string, capacityLitres: number) => ({
      id,
      driverName,
      driverNo,
      driverEpra: `EPRA-D-${id}`,
      truckPlate,
      truckEpra: `EPRA-T-${id}`,
      truckDetails: null,
      assignedTruckName: truckPlate,
      capacityLitres,
      contactId: null,
      contactName: null,
      fleetTruckId: id,
    });
    const all = [truck(1, "Sample Driver One", "D-001", "KDA 101A", 20_000), truck(2, "Sample Driver Two", "D-002", "KDB 202B", 15_000)];
    if (!ids?.length) return all;
    const wanted = new Set(ids);
    return all.filter((row) => wanted.has(row.id));
  }

  async getQuotation(quotationId: string): Promise<OdooQuotation | null> {
    for (const entry of memory.values()) {
      if (entry.quotation.id === quotationId) return entry.quotation;
    }
    return null;
  }

  async updateDraftQuotation(input: UpdateDraftQuotationInput): Promise<OdooQuotation> {
    const key = [...memory.entries()].find(([, v]) => v.quotation.id === String(input.saleOrderId) || v.quotation.id.includes(String(input.saleOrderId)));
    // Mock stores string ids; match by scanning amount keys and numeric-looking ids.
    for (const [idem, entry] of memory.entries()) {
      const q = entry.quotation;
      if (q.id === String(input.saleOrderId) || q.number.endsWith(String(input.saleOrderId))) {
        const lines = input.lines
          .filter((l) => l.quantityLitres > 0)
          .map((l) => ({
            product: l.product,
            odooProductId: l.odooProductId,
            quantityLitres: l.quantityLitres,
            unitPrice: l.unitPrice,
          }));
        const amountTotal = mockAmountTotal(lines);
        const updated = { ...q, amountTotal, lines, approvalStatus: q.approvalStatus ?? "draft", status: "draft" as const };
        memory.set(idem, { quotation: updated });
        return updated;
      }
    }
    void key;
    // Create a mock entry when tests pass a numeric id that wasn't in memory.
    const lines = input.lines
      .filter((l) => l.quantityLitres > 0)
      .map((l) => ({
        product: l.product,
        odooProductId: l.odooProductId,
        quantityLitres: l.quantityLitres,
        unitPrice: l.unitPrice,
      }));
    const amountTotal = mockAmountTotal(lines);
    const quotation = mockQuotation(`mock-amend:${input.saleOrderId}`, amountTotal, lines);
    quotation.id = String(input.saleOrderId);
    memory.set(`mock-amend:${input.saleOrderId}`, { quotation });
    return quotation;
  }

  async getPartnersPrepaymentCredit(partnerIds: number[]): Promise<Map<number, PartnerPrepaymentCredit>> {
    const out = new Map<number, PartnerPrepaymentCredit>();
    const verifiedAt = new Date().toISOString();
    for (const partnerId of partnerIds) {
      if (!partnerId) continue;
      out.set(partnerId, {
        partnerId,
        prepaymentAvailable: "0.00",
        prepaymentReserved: "0.00",
        creditAvailable: "0.00",
        verifiedAt,
        allocationSupported: true,
      });
    }
    return out;
  }

  async getPartnerPrepaymentCredit(partnerId: number): Promise<PartnerPrepaymentCredit | null> {
    if (!partnerId) return null;
    const map = await this.getPartnersPrepaymentCredit([partnerId]);
    return map.get(partnerId) ?? null;
  }

  async createPrepaymentReservation(input: {
    partnerId: number;
    amount: number;
    saleOrderId: number;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }> {
    void input;
    return { ledgerId: 900_000 + Math.floor(Math.random() * 1000) };
  }

  async releasePrepaymentReservation(input: {
    partnerId: number;
    amount: number;
    saleOrderId?: number | null;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }> {
    void input;
    return { ledgerId: 901_000 + Math.floor(Math.random() * 1000) };
  }

  async listPartnerPrepaymentLedger(_partnerId: number, _limit = 50) {
    return [];
  }

  async createPaymentDraft(input: PaymentDraftInput): Promise<OdooPaymentState> {
    const existing = mockPayments.get(input.idempotencyKey);
    if (existing) return { ...existing };
    const payment = { id: ++mockPaymentId, state: "draft" };
    mockPayments.set(input.idempotencyKey, payment);
    return { ...payment };
  }

  async writePaymentDraft(id: number): Promise<OdooPaymentState> {
    return this.setPaymentState(id, "draft");
  }

  async listCurrencies() {
    return [{ id: 92, code: "KES" }];
  }

  async postPayment(id: number): Promise<OdooPaymentState> {
    return this.setPaymentState(id, "posted");
  }

  async cancelPayment(id: number): Promise<OdooPaymentState> {
    return this.setPaymentState(id, "cancel");
  }

  async bookFuelOrder(): Promise<never> {
    throw new Error("Mock Odoo does not book live orders.");
  }

  async processKpcDelivery(_input: ProcessKpcDeliveryInput): Promise<never> {
    throw new Error("Mock Odoo does not process KPC deliveries.");
  }
  async settleInvoicedReceipts(_input: SettleInvoicedReceiptsInput): Promise<SettleInvoicedReceiptsResult> {
    return { matched: 0, consumed: 0, invoiceResidual: 0, walletAvailable: 0 };
  }

  async fetchGatePassPdf(_pickingId: number, orderName: string): Promise<OdooOrderDocument | null> {
    return {
      kind: "gate-pass",
      fileName: `Gate-pass-${orderName}.pdf`,
      bytes: Buffer.from(`%PDF-1.4 mock gate pass ${orderName}`),
    };
  }

  async fulfillPaidOrder(): Promise<never> {
    throw new Error("Mock Odoo does not book live orders.");
  }

  private noteId = 0;
  async postNote(_input: OdooNoteInput): Promise<{ messageId: number; authorMatched: boolean }> {
    this.noteId += 1;
    return { messageId: 800_000 + this.noteId, authorMatched: false };
  }

  async findMpesaPayment(code: string): Promise<OdooMpesaPayment | null> {
    const amount = MOCK_MPESA[code];
    return amount
      ? { id: 800000 + Number(code.slice(-6)), amount, date: "2026-11-19", state: "posted", ref: `MP-254700000000 - Test Payer - ${code}` }
      : null;
  }

  /** Like Odoo after the live client's checks: only a draft moves; anything else is left as it is. */
  private setPaymentState(id: number, state: string): OdooPaymentState {
    for (const payment of mockPayments.values()) {
      if (payment.id === id) {
        if (payment.state === "draft") payment.state = state;
        return { ...payment };
      }
    }
    // A draft made by another server instance: the mock just answers as Odoo would.
    return { id, state };
  }
}

export class UnconfiguredOdooClient implements OdooClient {
  readonly mode = "live" as const;

  private fail(): never {
    throw new Error(
      "Odoo live mode is selected but credentials are incomplete. Set ODOO_USERNAME and ODOO_API_KEY (and product IDs), or use ODOO_MODE=mock."
    );
  }

  async createQuotation(): Promise<OdooQuotation> {
    this.fail();
  }
  async listDriverRecords(_ids?: number[]): Promise<OdooDriverRecord[]> {
    this.fail();
  }
  async getQuotation(): Promise<OdooQuotation | null> {
    this.fail();
  }
  async updateDraftQuotation(_input: UpdateDraftQuotationInput): Promise<OdooQuotation> {
    this.fail();
  }
  async getPartnerPrepaymentCredit(_partnerId: number): Promise<PartnerPrepaymentCredit | null> {
    this.fail();
  }
  async getPartnersPrepaymentCredit(_partnerIds: number[]): Promise<Map<number, PartnerPrepaymentCredit>> {
    this.fail();
  }
  async createPaymentDraft(): Promise<OdooPaymentState> {
    this.fail();
  }
  async writePaymentDraft(): Promise<OdooPaymentState> {
    this.fail();
  }
  async listCurrencies(): Promise<OdooCurrency[]> {
    this.fail();
  }
  async postPayment(): Promise<OdooPaymentState> {
    this.fail();
  }
  async cancelPayment(): Promise<OdooPaymentState> {
    this.fail();
  }
  async findMpesaPayment(): Promise<OdooMpesaPayment | null> {
    this.fail();
  }
  async bookFuelOrder(): Promise<BookedFuelOrder> {
    this.fail();
  }
  async processKpcDelivery(_input: ProcessKpcDeliveryInput): Promise<PaidOrderFulfillment> {
    this.fail();
  }
  async settleInvoicedReceipts(_input: SettleInvoicedReceiptsInput): Promise<SettleInvoicedReceiptsResult> {
    this.fail();
  }
  async fetchGatePassPdf(_pickingId: number, _orderName: string): Promise<OdooOrderDocument | null> {
    this.fail();
  }
  async fulfillPaidOrder(): Promise<never> {
    this.fail();
  }
  async postNote(_input: OdooNoteInput): Promise<{ messageId: number; authorMatched: boolean }> {
    this.fail();
  }
}

export { odooConfigured } from "./config";

export function getOdooClient(): OdooClient {
  const env = odooEnv();
  if (env.mode === "live") {
    if (!odooConfigured()) return new UnconfiguredOdooClient();
    return new LiveOdooClient();
  }
  return new MockOdooClient();
}
