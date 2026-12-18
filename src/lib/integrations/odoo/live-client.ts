import type {
  CreateQuotationInput,
  OdooClient,
  OdooDriverRecord,
  QuotationTruckInput,
  OdooMpesaPayment,
  BookedFuelOrder,
  OdooOrderDocument,
  OdooPaymentState,
  OdooQuotation,
  PaidOrderFulfillment,
  PartnerPrepaymentCredit,
  PaymentDraftInput,
  KpcDeliveryProgressStage,
  ProcessKpcDeliveryInput,
  SettleInvoicedReceiptsInput,
  SettleInvoicedReceiptsResult,
  OdooNoteInput,
  UpdateDraftQuotationInput,
} from "./types";
import { QuotationApprovalRequiredError } from "./types";
import {
  odooEnv,
  odooPaymentsEnabled,
  odooProductIdForKind,
  ODOO_KES_CURRENCY_ID,
  ODOO_MPESA_JOURNAL_ID,
  ODOO_TRINITY,
} from "./config";
import type { FuelProductKind } from "./fuel-products";
import { resolveFuelProductExternalId } from "./fuel-products";
import {
  ACTIVE_SOURCE_LOCATION_EXTERNAL_IDS,
  fulfillmentForStation,
  LOADING_WAREHOUSES,
  resolveSourceLocationExternalId,
  type LoadingWarehouseKey,
} from "./quotation-contract";
import { dealerUnitPriceForStation, type DealerFuelProduct } from "./dealer-prices";
import { parseOdooExternalId } from "./external-ids";
import { odooAnswerText } from "./odoo-answer";
import { nairobiDatePlusMonth } from "@/lib/time/nairobi";
import { walletConsumptionDue } from "@/lib/orders/wallet-consumption";

type JsonRpcResult<T> = { jsonrpc: string; id: number | null; result?: T; error?: { message: string; data?: unknown } };

const M = ODOO_TRINITY.models;

/**
 * Live Odoo 17 JSON-RPC client for Trinity Energy Kenya (odoo.sh). The portal creates a
 * sale.order (quotation) for the dealer's res.partner with the portal's EPRA-based unit prices
 * and HOD-approves it before returning. The quotation stays valid for one month from the order.
 * the PFI is issued by the portal itself (src/lib/orders/pfi-*.ts), not by Odoo.
 */
export class LiveOdooClient implements OdooClient {
  readonly mode = "live" as const;
  private uid: number | null = null;
  private readonly env = odooEnv();
  /** Cache External ID → database id for this client instance */
  private readonly externalIdCache = new Map<string, number>();
  /** Cache ir.actions.report report_name → id and ir.model model → id for PDF renders. */
  private readonly reportIdCache = new Map<string, number>();
  private readonly modelIdCache = new Map<string, number>();
  /** Reused mail.template ids per report_name — avoid create/unlink on every PDF. */
  private readonly reportTemplateCache = new Map<string, number>();
  /** A hung Odoo fails the call (order → ODOO_SYNC_FAILED, staff retry) instead of hanging the request. */
  private timeoutMs = 8_000;

  private async rpc<T>(service: string, method: string, args: unknown[]): Promise<T> {
    const res = await fetch(`${this.env.baseUrl}/jsonrpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "call",
        params: { service, method, args },
        id: Date.now(),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Odoo HTTP ${res.status} from ${this.env.baseUrl}/jsonrpc`);
    }
    const payload = (await res.json()) as JsonRpcResult<T>;
    if (payload.error) {
      const data = payload.error.data as { message?: string } | undefined;
      const detail = typeof data?.message === "string" ? data.message.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
      throw new Error(detail || payload.error.message || "Odoo JSON-RPC error");
    }
    return payload.result as T;
  }

  private async authenticate(): Promise<number> {
    if (this.uid != null) return this.uid;
    const uid = await this.rpc<number | false>("common", "authenticate", [
      this.env.database,
      this.env.username,
      this.env.apiKey,
      {},
    ]);
    if (!uid) {
      throw new Error("Odoo authentication failed. Check ODOO_USERNAME and ODOO_API_KEY.");
    }
    this.uid = uid;
    return uid;
  }

  private async execute<T>(model: string, method: string, args: unknown[], kwargs: Record<string, unknown> = {}) {
    const uid = await this.authenticate();
    return this.rpc<T>("object", "execute_kw", [
      this.env.database,
      uid,
      this.env.apiKey,
      model,
      method,
      args,
      kwargs,
    ]);
  }

  /**
   * Resolve an Odoo External ID (`module.name`) to a database id via ir.model.data.
   */
  private async resolveExternalId(externalId: string, expectedModel?: string): Promise<number> {
    const cached = this.externalIdCache.get(externalId);
    if (cached != null) return cached;

    const { module, name } = parseOdooExternalId(externalId);
    const rows = await this.execute<Array<{ res_id: number; model: string }>>(
      M.modelData,
      "search_read",
      [
        [
          ["module", "=", module],
          ["name", "=", name],
        ],
      ],
      { fields: ["res_id", "model"], limit: 1 }
    );
    const row = rows[0];
    if (!row?.res_id) {
      throw new Error(`Odoo External ID "${externalId}" was not found in ir.model.data.`);
    }
    if (expectedModel && row.model !== expectedModel) {
      throw new Error(
        `Odoo External ID "${externalId}" points to ${row.model}, expected ${expectedModel}.`
      );
    }
    this.externalIdCache.set(externalId, row.res_id);
    return row.res_id;
  }

  /**
   * Resolve source location External ID for sale.order.source_location_id.
   * Exports may be stock.location or stock.quant (product@location) — quants yield location_id.
   */
  private async resolveSourceLocationId(externalId: string): Promise<number> {
    const cached = this.externalIdCache.get(`location:${externalId}`);
    if (cached != null) return cached;

    const { module, name } = parseOdooExternalId(externalId);
    const rows = await this.execute<Array<{ res_id: number; model: string }>>(
      M.modelData,
      "search_read",
      [
        [
          ["module", "=", module],
          ["name", "=", name],
        ],
      ],
      { fields: ["res_id", "model"], limit: 1 }
    );
    const row = rows[0];
    if (!row?.res_id) {
      throw new Error(`Odoo External ID "${externalId}" was not found in ir.model.data.`);
    }

    if (row.model === M.stockLocation) {
      this.externalIdCache.set(`location:${externalId}`, row.res_id);
      return row.res_id;
    }

    if (row.model === M.stockQuant) {
      const quants = await this.execute<Array<{ location_id: [number, string] }>>(
        M.stockQuant,
        "read",
        [[row.res_id], ["location_id"]]
      );
      const locationId = quants[0]?.location_id?.[0];
      if (!locationId) {
        throw new Error(
          `Odoo stock.quant "${externalId}" (id ${row.res_id}) has no location_id.`
        );
      }
      this.externalIdCache.set(`location:${externalId}`, locationId);
      return locationId;
    }

    throw new Error(
      `Odoo External ID "${externalId}" points to ${row.model}; expected ${M.stockLocation} or ${M.stockQuant}.`
    );
  }

  /**
   * Resolve a product External ID to product.product for sale.order.line.product_id.
   * Candidates from Odoo export are product.template — find the related variant.
   */
  private async productId(product: FuelProductKind, explicitId?: number | null): Promise<number> {
    if (explicitId) return explicitId;

    const externalId = resolveFuelProductExternalId(product);
    if (externalId) {
      const cached = this.externalIdCache.get(externalId);
      if (cached != null) return cached;
      const { module, name } = parseOdooExternalId(externalId);
      const rows = await this.execute<Array<{ res_id: number; model: string }>>(
        M.modelData,
        "search_read",
        [
          [
            ["module", "=", module],
            ["name", "=", name],
          ],
        ],
        { fields: ["res_id", "model"], limit: 1 }
      );
      const row = rows[0];
      if (!row?.res_id) {
        throw new Error(`Odoo External ID "${externalId}" was not found in ir.model.data.`);
      }

      if (row.model === M.productVariant) {
        this.externalIdCache.set(externalId, row.res_id);
        return row.res_id;
      }

      if (row.model === M.productTemplate) {
        const variantIds = await this.execute<number[]>(
          M.productVariant,
          "search",
          [[["product_tmpl_id", "=", row.res_id]]],
          { limit: 1 }
        );
        if (!variantIds[0]) {
          throw new Error(
            `Odoo product template "${externalId}" (id ${row.res_id}) has no product.product variant.`
          );
        }
        this.externalIdCache.set(externalId, variantIds[0]);
        return variantIds[0];
      }

      throw new Error(
        `Odoo External ID "${externalId}" points to ${row.model}; expected ${M.productTemplate} or ${M.productVariant}.`
      );
    }

    const legacyId = odooProductIdForKind(product);
    if (legacyId) return legacyId;

    throw new Error(
      `Missing Odoo product External ID for ${product}. Set fuel-products.json externalIds.${product} or ODOO_PRODUCT_${product}_EXTERNAL_ID.`
    );
  }

  private async resolvePartnerId(
    input: Pick<CreateQuotationInput, "dealerCode" | "dealerName" | "odooPartnerId" | "odooPartnerExternalId">
  ): Promise<number> {
    if (input.odooPartnerExternalId) {
      return this.resolveExternalId(input.odooPartnerExternalId, M.partner);
    }
    if (input.odooPartnerId) return input.odooPartnerId;

    const byRef = await this.execute<number[]>(
      M.partner,
      "search",
      [
        [
          ["customer_rank", ">", 0],
          ["ref", "=", input.dealerCode],
        ],
      ],
      { limit: 1 }
    );
    if (byRef[0]) return byRef[0];
    // No match by name: two Odoo customers can share one, and the quotation would go to the wrong one.

    throw new Error(
      `No Odoo customer found for dealer "${input.dealerName}" (code ${input.dealerCode}). Set odooPartnerExternalId or odooPartnerId on the dealer organization (${M.partner}).`
    );
  }

  async createQuotation(input: CreateQuotationInput): Promise<OdooQuotation> {
    const existingIds = await this.execute<number[]>(
      M.saleOrder,
      "search",
      [[["client_order_ref", "=", input.idempotencyKey]]],
      { limit: 1 }
    );
    const validityDate = nairobiDatePlusMonth(input.orderedAt ? new Date(input.orderedAt) : new Date());
    if (existingIds[0]) {
      if (input.trucks?.length) await this.attachTruckLines(existingIds[0], input.trucks);
      // Keep draft — do not auto HOD-approve (Phase 1 Decision 3).
      await this.execute(M.saleOrder, "write", [[existingIds[0]], { validity_date: validityDate }]).catch(() => undefined);
      const existing = await this.getQuotation(String(existingIds[0]));
      if (existing) return existing;
    }

    const fulfillment = input.stationCode ? fulfillmentForStation(input.stationCode) : null;

    const noteParts = [
      `Portal order: ${input.idempotencyKey}`,
      input.stationName ? `Station: ${input.stationName}` : null,
      fulfillment ? `Loading warehouse: ${fulfillment.warehouseName}` : null,
      fulfillment ? `Source location: ${fulfillment.sourceLocationName}` : null,
      input.requestedDeliveryDate
        ? `Requested delivery: ${input.requestedDeliveryDate.slice(0, 10)}`
        : null,
      input.dealerReference ? `Dealer reference: ${input.dealerReference}` : null,
      input.notes ? `Notes: ${input.notes}` : null,
    ].filter(Boolean);

    // Partner + products + warehouse/location/station are independent — resolve in one wave.
    const [partnerId, orderLines, warehouseId, sourceLocationId, stationId] = await Promise.all([
      this.resolvePartnerId(input),
      Promise.all(
        input.lines.map(async (line) => {
          const epraProduct = (line.product === "PMS" || line.product === "AGO"
            ? line.product
            : null) as DealerFuelProduct | null;
          // Prefer the unit price already resolved by syncQuotation — avoid a second Neon price-map load.
          const unitPrice =
            line.unitPrice ??
            (input.stationCode && epraProduct
              ? await dealerUnitPriceForStation(input.stationCode, epraProduct)
              : null);

          return [
            0,
            0,
            {
              /** product.product variant id (API); resolved from External ID when set */
              product_id: await this.productId(line.product, line.odooProductId),
              product_uom_qty: line.quantityLitres,
              ...(unitPrice != null ? { price_unit: unitPrice } : {}),
              name: `${line.product} — ${line.quantityLitres.toLocaleString()} L`,
            },
          ] as [0, 0, Record<string, unknown>];
        })
      ),
      fulfillment
        ? this.resolveExternalId(fulfillment.warehouseExternalId, "stock.warehouse")
        : Promise.resolve(undefined as number | undefined),
      fulfillment?.sourceLocationExternalId
        ? this.resolveSourceLocationId(fulfillment.sourceLocationExternalId)
        : Promise.resolve(undefined as number | undefined),
      (async (): Promise<number | undefined> => {
        if (fulfillment?.odooStationExternalId) {
          return this.resolveExternalId(fulfillment.odooStationExternalId);
        }
        if (fulfillment) return fulfillment.odooStationId ?? input.odooStationId ?? undefined;
        return input.odooStationId ?? undefined;
      })(),
    ]);

    const orderId = await this.execute<number>(M.saleOrder, "create", [
      {
        partner_id: partnerId,
        /** Fuel dealer portal orders — matches Sale Type selection on the quotation form */
        sale_type: "fuels",
        /** Invoice + delivery default to the same dealer partner (station noted below) */
        partner_invoice_id: partnerId,
        partner_shipping_id: partnerId,
        client_order_ref: input.idempotencyKey,
        note: noteParts.join("\n"),
        origin: input.idempotencyKey,
        order_line: orderLines,
        ...(stationId != null ? { station_id: stationId } : {}),
        ...(warehouseId != null ? { warehouse_id: warehouseId } : {}),
        ...(sourceLocationId != null ? { source_location_id: sourceLocationId } : {}),
        validity_date: validityDate,
        ...(input.trucks?.length ? { truck_line_ids: this.truckLineCommands(input.trucks) } : {}),
      },
    ]);
    // Draft only — automatic HOD approval removed (Phase 1 Decision 3).
    // approveFuelQuotation remains for the future manual-approval phase.

    const created = await this.getQuotation(String(orderId));
    if (!created) throw new Error("Odoo created a quotation but read-back failed.");
    return { ...created, lines: input.lines };
  }

  /**
   * Driver - Truck Details lines. Related plate and EPRA fields are read from truck.driver
   * and are not writable. Capacity and the linked contact are stored on the line.
   * This does not create a delivery order.
   */
  private truckLineCommands(trucks: QuotationTruckInput[]) {
    return trucks.map((truck) => [
      0,
      0,
      {
        truck_details_id: truck.odooDriverRecordId,
        capacity: truck.capacityLitres,
        ...(truck.odooContactId ? { driver_id: truck.odooContactId } : {}),
      },
    ]);
  }

  private async attachTruckLines(saleOrderId: number, trucks: QuotationTruckInput[]) {
    if (trucks.length === 0) return;
    const existing = await this.execute<Array<{ truck_details_id: [number, string] | false }>>(
      "sale.order.truck",
      "search_read",
      [[["order_id", "=", saleOrderId]]],
      { fields: ["truck_details_id"] }
    );
    const attached = new Set(
      existing.flatMap((row) => (Array.isArray(row.truck_details_id) ? [row.truck_details_id[0]] : []))
    );
    const missing = trucks.filter((truck) => !attached.has(truck.odooDriverRecordId));
    if (missing.length === 0) return;
    await this.execute("sale.order", "write", [[saleOrderId], { truck_line_ids: this.truckLineCommands(missing) }]);
  }

  async listDriverRecords(ids?: number[]): Promise<OdooDriverRecord[]> {
    type RawDriver = {
      id: number;
      name: string;
      driver_no: string | false;
      driver_epra: string | false;
      truck_details: string | false;
      truck_epra: string | false;
      partner_id: [number, string] | false;
      delivery_truck_id: [number, string] | false;
    };
    const uniqueIds = ids?.length ? [...new Set(ids.filter((id) => Number.isFinite(id) && id > 0))] : null;
    const drivers = await this.execute<RawDriver[]>(
      "truck.driver",
      "search_read",
      [uniqueIds ? [["id", "in", uniqueIds]] : []],
      {
        fields: ["name", "driver_no", "driver_epra", "truck_details", "truck_epra", "partner_id", "delivery_truck_id"],
        order: "name asc, id asc",
        limit: uniqueIds ? Math.max(uniqueIds.length, 1) : 500,
      }
    );
    const truckIds = [...new Set(drivers.flatMap((row) => (Array.isArray(row.delivery_truck_id) ? [row.delivery_truck_id[0]] : [])))];
    const capacities = new Map<number, number>();
    if (truckIds.length > 0) {
      const trucks = await this.execute<Array<{ id: number; total_capacity: number }>>(
        "delivery.truck",
        "read",
        [truckIds, ["total_capacity"]]
      );
      for (const truck of trucks) capacities.set(truck.id, Number(truck.total_capacity) || 0);
    }
    const text = (value: string | false) => (typeof value === "string" && value.trim() ? value.trim() : null);
    return drivers.map((row) => {
      const truck = Array.isArray(row.delivery_truck_id) ? row.delivery_truck_id : null;
      const contact = Array.isArray(row.partner_id) ? row.partner_id : null;
      return {
        id: row.id,
        driverName: row.name,
        driverNo: text(row.driver_no) ?? "",
        driverEpra: text(row.driver_epra),
        truckDetails: text(row.truck_details),
        assignedTruckName: truck ? text(truck[1]) : null,
        truckPlate: text(row.truck_details) ?? (truck ? text(truck[1]) : null),
        truckEpra: text(row.truck_epra),
        capacityLitres: truck ? capacities.get(truck[0]) ?? 0 : 0,
        contactId: contact ? contact[0] : null,
        contactName: contact ? text(contact[1]) : null,
        fleetTruckId: truck ? truck[0] : null,
      };
    });
  }

  /**
   * Submit + HOD-approve a fuel quotation. Kept for the future TRI manual-approval phase.
   * Must not be called from createQuotation, amendment, PFI, receipting, or booking.
   */
  async approveFuelQuotationForStaff(saleOrderId: number, validityDate?: string) {
    const date = validityDate ?? nairobiDatePlusMonth(new Date());
    return this.approveFuelQuotation(saleOrderId, date);
  }

  /**
   * A cancelled quotation is not reopened here.
   * @deprecated Auto paths must not call this — use approveFuelQuotationForStaff from a future manual UI only.
   */
  private async approveFuelQuotation(saleOrderId: number, validityDate: string) {
    const read = async () => {
      const rows = await this.execute<
        Array<{ id: number; name: string; state: string; approval_status: string }>
      >(M.saleOrder, "read", [[saleOrderId], ["name", "state", "approval_status"]]);
      const row = rows[0];
      if (!row) throw new Error(`Odoo sales order ${saleOrderId} was not found.`);
      return row;
    };
    let order = await read();
    if (order.state === "cancel") {
      throw new Error(`Odoo quotation ${order.name} is cancelled, so it cannot be approved.`);
    }
    const pastHod = ["hod_approved", "order_booking", "hold", "cs_review", "pending_hod_marketing", "approved"];
    if (pastHod.includes(order.approval_status) || order.state === "sale" || order.state === "done") return;

    // Validity + submit in one write/action wave when still draft — one fewer round-trip when possible.
    await this.execute(M.saleOrder, "write", [[saleOrderId], { validity_date: validityDate }]);
    if (order.approval_status === "draft") {
      await this.execute(M.saleOrder, "action_submit_for_approval", [[saleOrderId]]);
      order = await read();
    }
    if (order.approval_status === "pending_hod") {
      await this.execute(M.saleOrder, "action_hod_approve_quotation", [[saleOrderId]]);
      order = await read();
    }
    if (order.approval_status !== "hod_approved" && !pastHod.includes(order.approval_status)) {
      throw new Error(`Odoo left ${order.name} as “${order.approval_status}” instead of an HOD-approved quotation.`);
    }
  }

  async getQuotation(quotationId: string): Promise<OdooQuotation | null> {
    const id = Number(quotationId);
    if (!Number.isFinite(id)) return null;
    const rows = await this.execute<
      Array<{
        id: number;
        name: string;
        amount_total: number;
        state: string;
        approval_status?: string;
        currency_id: [number, string];
        order_line?: number[];
      }>
    >(M.saleOrder, "read", [[id], ["name", "amount_total", "state", "approval_status", "currency_id", "order_line"]]);
    const row = rows[0];
    if (!row) return null;
    let lines: OdooQuotation["lines"] = [];
    if (row.order_line?.length) {
      const lineRows = await this.execute<
        Array<{
          id: number;
          product_id: [number, string] | false;
          product_uom_qty: number;
          price_unit: number;
          name: string;
        }>
      >("sale.order.line", "read", [row.order_line, ["product_id", "product_uom_qty", "price_unit", "name"]]);
      lines = lineRows.map((line) => {
        const label = String(line.name || (Array.isArray(line.product_id) ? line.product_id[1] : "")).toUpperCase();
        const product = label.includes("PMS") ? ("PMS" as const) : label.includes("AGO") ? ("AGO" as const) : ("AGO" as const);
        return {
          product,
          odooProductId: Array.isArray(line.product_id) ? line.product_id[0] : null,
          quantityLitres: Number(line.product_uom_qty) || 0,
          unitPrice: Number(line.price_unit) || null,
        };
      });
    }
    return {
      id: String(row.id),
      number: row.name,
      currency: row.currency_id?.[1] || "KES",
      amountTotal: Number(row.amount_total || 0).toFixed(2),
      status: row.state === "sent" || row.state === "sale" ? "sent" : "draft",
      approvalStatus: row.approval_status ?? null,
      lines,
      model: M.saleOrder,
    };
  }

  /**
   * Amend an editable draft fuel quotation in place. Rejects HOD-approved / booked quotes.
   * Does not submit for approval or HOD-approve.
   */
  async updateDraftQuotation(input: UpdateDraftQuotationInput): Promise<OdooQuotation> {
    const order = await this.readSale(input.saleOrderId);
    if (order.state === "cancel") {
      throw new Error(`Odoo quotation ${order.name} is cancelled and cannot be amended.`);
    }
    const editable =
      order.approval_status === "draft" ||
      order.approval_status === "pending_hod" ||
      order.approval_status === "cs_review";
    if (!editable || order.state === "sale" || order.state === "done") {
      throw new Error(
        `Odoo quotation ${order.name} is “${order.approval_status}” and cannot be amended in TRI until it is returned to an editable draft state.`
      );
    }

    const existingLines = await this.execute<
      Array<{ id: number; product_id: [number, string] | false; product_uom_qty: number }>
    >("sale.order.line", "search_read", [[["order_id", "=", input.saleOrderId]]], {
      fields: ["product_id", "product_uom_qty"],
    });

    const productIdByKind = new Map<string, number>();
    for (const line of input.lines) {
      const pid = await this.productId(line.product, line.odooProductId);
      productIdByKind.set(line.product, pid);
    }

    const commands: Array<[number, number, Record<string, unknown>?] | [number, number]> = [];
    const matchedExisting = new Set<number>();

    for (const line of input.lines) {
      if (line.quantityLitres <= 0) continue;
      const productId = productIdByKind.get(line.product)!;
      const existing = existingLines.find(
        (row) => Array.isArray(row.product_id) && row.product_id[0] === productId && !matchedExisting.has(row.id)
      );
      if (existing) {
        matchedExisting.add(existing.id);
        commands.push([
          1,
          existing.id,
          {
            product_uom_qty: line.quantityLitres,
            price_unit: line.unitPrice,
            name: `${line.product} — ${line.quantityLitres.toLocaleString()} L`,
          },
        ]);
      } else {
        commands.push([
          0,
          0,
          {
            product_id: productId,
            product_uom_qty: line.quantityLitres,
            price_unit: line.unitPrice,
            name: `${line.product} — ${line.quantityLitres.toLocaleString()} L`,
          },
        ]);
      }
    }
    for (const row of existingLines) {
      if (!matchedExisting.has(row.id)) commands.push([2, row.id]);
    }

    const writePayload: Record<string, unknown> = {};
    if (commands.length) writePayload.order_line = commands;
    if (input.trucks) {
      const truckRows = await this.execute<Array<{ id: number }>>("sale.order.truck", "search_read", [
        [["order_id", "=", input.saleOrderId]],
      ], { fields: ["id"] });
      const truckCommands: Array<[number, number, Record<string, unknown>?] | [number, number]> = truckRows.map(
        (row) => [2, row.id] as [number, number]
      );
      for (const truck of input.trucks) {
        truckCommands.push([
          0,
          0,
          {
            truck_details_id: truck.odooDriverRecordId,
            capacity: truck.capacityLitres,
            ...(truck.odooContactId ? { driver_id: truck.odooContactId } : {}),
          },
        ]);
      }
      writePayload.truck_line_ids = truckCommands;
    }

    const warehouseKey =
      input.warehouseKey && LOADING_WAREHOUSES[input.warehouseKey]
        ? (input.warehouseKey as LoadingWarehouseKey)
        : null;
    if (warehouseKey) {
      const wh = LOADING_WAREHOUSES[warehouseKey];
      const sourceExternalId =
        resolveSourceLocationExternalId(warehouseKey) || wh.sourceLocation.odooLocationExternalId;
      const [warehouseId, sourceLocationId] = await Promise.all([
        this.resolveExternalId(wh.odooWarehouseExternalId, "stock.warehouse"),
        sourceExternalId
          ? this.resolveSourceLocationId(sourceExternalId)
          : Promise.resolve(undefined as number | undefined),
      ]);
      if (warehouseId != null) writePayload.warehouse_id = warehouseId;
      if (sourceLocationId != null) writePayload.source_location_id = sourceLocationId;
    }

    if (Object.keys(writePayload).length) {
      await this.execute(M.saleOrder, "write", [[input.saleOrderId], writePayload]);
    }

    const updated = await this.getQuotation(String(input.saleOrderId));
    if (!updated) throw new Error(`Odoo quotation ${input.saleOrderId} was not found after amendment.`);
    return updated;
  }

  async getPartnersPrepaymentCredit(partnerIds: number[]): Promise<Map<number, PartnerPrepaymentCredit>> {
    const unique = [
      ...new Set(partnerIds.filter((id) => Number.isFinite(id) && id > 0).map((id) => Math.trunc(id))),
    ];
    const out = new Map<number, PartnerPrepaymentCredit>();
    if (unique.length === 0) return out;
    const rows = await this.execute<
      Array<{
        id: number;
        prepayment_available_balance?: number;
        prepayment_reserved_balance?: number;
        credit_available_balance?: number;
      }>
    >(
      "res.partner",
      "read",
      [
        unique,
        [
          "prepayment_available_balance",
          "prepayment_reserved_balance",
          "credit_available_balance",
        ],
      ]
    );
    const money = (n: number | undefined) => Number(n || 0).toFixed(2);
    const verifiedAt = new Date().toISOString();
    for (const row of rows ?? []) {
      if (!row?.id) continue;
      out.set(row.id, {
        partnerId: row.id,
        prepaymentAvailable: money(row.prepayment_available_balance),
        prepaymentReserved: money(row.prepayment_reserved_balance),
        creditAvailable: money(row.credit_available_balance),
        verifiedAt,
        // Gate 0 (2026-12-15): API user has create on credit.prepayment.ledger (reservation/consumption).
        allocationSupported: true,
      });
    }
    return out;
  }

  async getPartnerPrepaymentCredit(partnerId: number): Promise<PartnerPrepaymentCredit | null> {
    if (!Number.isFinite(partnerId) || partnerId <= 0) return null;
    const map = await this.getPartnersPrepaymentCredit([partnerId]);
    return map.get(Math.trunc(partnerId)) ?? null;
  }

  /**
   * Reserve customer prepayment wallet funds against a sales order (cross-order credit).
   * Creates a posted credit.prepayment.ledger reservation row.
   */
  async createPrepaymentReservation(input: {
    partnerId: number;
    amount: number;
    saleOrderId: number;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }> {
    if (!(input.amount > 0) || !Number.isFinite(input.amount)) {
      throw new Error("Reservation amount must be a positive number.");
    }
    const id = await this.execute<number>("credit.prepayment.ledger", "create", [
      {
        partner_id: input.partnerId,
        transaction_type: "reservation",
        amount: input.amount,
        sale_order_id: input.saleOrderId,
        allocation_scope: "parent",
        source_ref: input.sourceRef.slice(0, 200),
        notes: (input.notes || "TRI customer credit reservation").slice(0, 500),
        state: "posted",
        date: new Date().toISOString().slice(0, 10),
      },
    ]);
    if (!Number.isFinite(id)) throw new Error("Odoo did not return a prepayment ledger id.");
    return { ledgerId: id };
  }

  /** Release a prior reservation (reservation_release) when allocation must be undone. */
  async releasePrepaymentReservation(input: {
    partnerId: number;
    amount: number;
    saleOrderId?: number | null;
    sourceRef: string;
    notes?: string;
  }): Promise<{ ledgerId: number }> {
    if (!(input.amount > 0) || !Number.isFinite(input.amount)) {
      throw new Error("Release amount must be a positive number.");
    }
    const id = await this.execute<number>("credit.prepayment.ledger", "create", [
      {
        partner_id: input.partnerId,
        transaction_type: "reservation_release",
        amount: input.amount,
        ...(input.saleOrderId ? { sale_order_id: input.saleOrderId } : {}),
        allocation_scope: "parent",
        source_ref: input.sourceRef.slice(0, 200),
        notes: (input.notes || "TRI customer credit reservation release").slice(0, 500),
        state: "posted",
        date: new Date().toISOString().slice(0, 10),
      },
    ]);
    if (!Number.isFinite(id)) throw new Error("Odoo did not return a prepayment ledger id.");
    return { ledgerId: id };
  }

  async listPartnerPrepaymentLedger(
    partnerId: number,
    limit = 50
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
  > {
    const rows = await this.execute<
      Array<{
        id: number;
        name: string;
        transaction_type: string;
        amount: number;
        signed_amount: number;
        balance_after: number;
        sale_order_id: [number, string] | false;
        payment_id: [number, string] | false;
        source_ref: string | false;
        date: string | false;
        state: string;
      }>
    >(
      "credit.prepayment.ledger",
      "search_read",
      [[["partner_id", "=", partnerId], ["state", "=", "posted"]]],
      {
        fields: [
          "name",
          "transaction_type",
          "amount",
          "signed_amount",
          "balance_after",
          "sale_order_id",
          "payment_id",
          "source_ref",
          "date",
          "state",
        ],
        limit,
        order: "date desc, id desc",
      }
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      transactionType: r.transaction_type,
      amount: Number(r.amount || 0),
      signedAmount: Number(r.signed_amount || 0),
      balanceAfter: Number(r.balance_after || 0),
      saleOrderId: Array.isArray(r.sale_order_id) ? r.sale_order_id[0] : null,
      paymentId: Array.isArray(r.payment_id) ? r.payment_id[0] : null,
      sourceRef: r.source_ref || null,
      date: r.date || null,
      state: r.state,
    }));
  }

  /**
   * Apply this order's receipts to its posted invoice, then consume that amount
   * from the prepayment wallet. Safe to call again: an invoice already matched
   * is left alone, and a consumption already posted is not repeated.
   */
  async settleInvoicedReceipts(input: SettleInvoicedReceiptsInput): Promise<SettleInvoicedReceiptsResult> {
    const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const paymentIds = [...new Set(input.paymentIds.filter((id) => Number.isFinite(id) && id > 0))];
    if (paymentIds.length === 0) {
      const invoice = await this.readInvoiceResidual(input.invoiceId);
      const credit = await this.getPartnerPrepaymentCredit(invoice.partnerId);
      return {
        matched: 0,
        consumed: 0,
        invoiceResidual: invoice.residual,
        walletAvailable: Number(credit?.prepaymentAvailable ?? 0),
      };
    }

    const invoiceLines = await this.receivableLines([["move_id", "=", input.invoiceId], ["debit", ">", 0]]);
    const paymentLines = await this.receivableLines([
      ["payment_id", "in", paymentIds],
      ["credit", ">", 0],
    ]);
    if (invoiceLines.length === 0) {
      throw new Error(`Invoice ${input.invoiceId} has no debtor line to match.`);
    }

    let guard = 0;
    while (guard < 12) {
      guard += 1;
      const invoiceLine = invoiceLines.find((line) => line.residual > 0.009);
      const paymentLine = paymentLines.find((line) => line.residual < -0.009);
      if (!invoiceLine || !paymentLine) break;
      await this.execute("account.move.line", "reconcile", [[invoiceLine.id, paymentLine.id]]);
      const refreshed = await this.receivableLines([["id", "in", [invoiceLine.id, paymentLine.id]]]);
      for (const line of refreshed) {
        const target = line.id === invoiceLine.id ? invoiceLine : paymentLine;
        target.residual = line.residual;
      }
    }

    const matched = round(
      paymentLines.reduce((sum, line) => sum + Math.max(0, line.credit + line.residual), 0),
    );
    const invoice = await this.readInvoiceResidual(input.invoiceId);
    const deposits = await this.depositTotal(paymentIds);
    const sourceRef = `TRI-INVOICE-APPLY:${input.invoiceId}`;
    const already = await this.consumptionTotal(sourceRef);
    const due = walletConsumptionDue(matched, deposits, already);
    let consumed = 0;
    if (due > 0.009) {
      const before = Number((await this.getPartnerPrepaymentCredit(invoice.partnerId))?.prepaymentAvailable ?? 0);
      const ledgerId = await this.execute<number>("credit.prepayment.ledger", "create", [
        {
          partner_id: invoice.partnerId,
          transaction_type: "consumption",
          amount: due,
          sale_order_id: input.saleOrderId,
          invoice_id: input.invoiceId,
          ...(paymentIds.length === 1 ? { payment_id: paymentIds[0] } : {}),
          source_model: "account.move",
          source_res_id: input.invoiceId,
          source_ref: sourceRef,
          notes: `Applied KES ${due.toFixed(2)} of customer prepayment to ${invoice.name}.`,
          state: "posted",
          date: this.nairobiDate(),
        },
      ]);
      const [row] = await this.execute<Array<{ signed_amount: number; state: string }>>("credit.prepayment.ledger", "read", [
        [ledgerId],
        ["signed_amount", "state"],
      ]);
      const after = Number((await this.getPartnerPrepaymentCredit(invoice.partnerId))?.prepaymentAvailable ?? 0);
      const dropped = round(before - after);
      if (!row || row.state !== "posted" || row.signed_amount >= -0.009 || dropped + 0.02 < due) {
        if (row?.state === "posted") {
          await this.execute("credit.prepayment.ledger", "write", [[ledgerId], { state: "cancelled" }]).catch(() => undefined);
        }
        throw new Error(
          `Wallet consumption of KES ${due.toFixed(2)} for ${invoice.name} did not reduce available credit (before ${before.toFixed(2)}, after ${after.toFixed(2)}).`,
        );
      }
      consumed = due;
    }

    const credit = await this.getPartnerPrepaymentCredit(invoice.partnerId);
    return {
      matched,
      consumed,
      invoiceResidual: invoice.residual,
      walletAvailable: Number(credit?.prepaymentAvailable ?? 0),
    };
  }

  private nairobiDate(at: Date = new Date()): string {
    const local = new Date(at.getTime() + 3 * 60 * 60 * 1000);
    const y = local.getUTCFullYear();
    const m = String(local.getUTCMonth() + 1).padStart(2, "0");
    const d = String(local.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  private async readInvoiceResidual(invoiceId: number): Promise<{ name: string; partnerId: number; residual: number }> {
    const [row] = await this.execute<
      Array<{ name: string; partner_id: [number, string] | false; amount_residual: number }>
    >("account.move", "read", [[invoiceId], ["name", "partner_id", "amount_residual"]]);
    if (!row || !Array.isArray(row.partner_id)) throw new Error(`Invoice ${invoiceId} was not found.`);
    return { name: row.name, partnerId: row.partner_id[0], residual: Number(row.amount_residual || 0) };
  }

  private async receivableLines(domain: unknown[]): Promise<Array<{ id: number; residual: number; credit: number }>> {
    const rows = await this.execute<Array<{ id: number; amount_residual: number; credit: number }>>(
      "account.move.line",
      "search_read",
      [[...domain, ["account_id.account_type", "=", "asset_receivable"]]],
      { fields: ["amount_residual", "credit"], limit: 20 },
    );
    return rows.map((row) => ({
      id: row.id,
      residual: Number(row.amount_residual || 0),
      credit: Number(row.credit || 0),
    }));
  }

  private async depositTotal(paymentIds: number[]): Promise<number> {
    const rows = await this.execute<Array<{ amount: number }>>("credit.prepayment.ledger", "search_read", [
      [
        ["payment_id", "in", paymentIds],
        ["transaction_type", "=", "deposit"],
        ["state", "=", "posted"],
      ],
    ], { fields: ["amount"], limit: 20 });
    return rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  }

  private async consumptionTotal(sourceRef: string): Promise<number> {
    const rows = await this.execute<Array<{ amount: number }>>("credit.prepayment.ledger", "search_read", [
      [
        ["source_ref", "=", sourceRef],
        ["transaction_type", "=", "consumption"],
        ["state", "=", "posted"],
      ],
    ], { fields: ["amount"], limit: 10 });
    return rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  }

  private assertPaymentsEnabled() {
    if (!odooPaymentsEnabled()) {
      throw new Error("Odoo payments are switched off (set ODOO_PAYMENTS_LIVE=1 after the approved live test).");
    }
  }

  private async paymentState(id: number): Promise<OdooPaymentState> {
    const rows = await this.execute<Array<{ id: number; state: string }>>(M.payment, "read", [[id], ["state"]]);
    if (!rows[0]) throw new Error(`Odoo payment ${id} was not found.`);
    return { id, state: rows[0].state };
  }

  async createPaymentDraft(input: PaymentDraftInput): Promise<OdooPaymentState> {
    this.assertPaymentsEnabled();
    const partnerId = await this.resolvePartnerId(input);
    const amount = Number(input.amount);
    // A retry after a crash must not make a second draft: reuse the identical one.
    const existing = await this.execute<number[]>(
      M.payment,
      "search",
      [
        [
          ["partner_id", "=", partnerId],
          ["journal_id", "=", input.journalId],
          ["amount", "=", amount],
          ["ref", "=", input.reference],
          ["state", "=", "draft"],
        ],
      ],
      { limit: 1 }
    );
    if (existing[0]) {
      // Older drafts may lack prepayment flags — stamp them before staff post.
      if (input.saleOrderId) {
        await this.execute(M.payment, "write", [
          [existing[0]],
          { is_prepayment: true, sale_order_id: input.saleOrderId },
        ]);
      }
      return { id: existing[0], state: "draft" };
    }
    const id = await this.execute<number>(M.payment, "create", [
      {
        is_internal_transfer: false,
        payment_type: "inbound",
        partner_type: "customer",
        partner_id: partnerId,
        amount,
        currency_id: input.currencyId ?? ODOO_KES_CURRENCY_ID,
        date: input.date,
        ref: input.reference,
        journal_id: input.journalId,
        payment_method_line_id: input.paymentMethodLineId,
        partner_bank_id: input.partnerBankId,
        // Cash-customer fuel booking reads the prepayment ledger created on post.
        is_prepayment: true,
        ...(input.saleOrderId ? { sale_order_id: input.saleOrderId } : {}),
      },
    ]);
    return { id, state: "draft" };
  }

  async writePaymentDraft(id: number, input: PaymentDraftInput): Promise<OdooPaymentState> {
    this.assertPaymentsEnabled();
    const before = await this.paymentState(id);
    if (before.state !== "draft") return before;
    await this.execute(M.payment, "write", [
      [id],
      {
        amount: Number(input.amount),
        currency_id: input.currencyId ?? ODOO_KES_CURRENCY_ID,
        date: input.date,
        ref: input.reference,
        journal_id: input.journalId,
        payment_method_line_id: input.paymentMethodLineId,
        partner_bank_id: input.partnerBankId,
        is_prepayment: true,
        ...(input.saleOrderId ? { sale_order_id: input.saleOrderId } : {}),
      },
    ]);
    return this.paymentState(id);
  }

  async listCurrencies() {
    const rows = await this.execute<Array<{ id: number; name: string }>>(
      "res.currency",
      "search_read",
      [[["active", "=", true]]],
      { fields: ["name"], limit: 40 }
    );
    const list = rows.map((row) => ({ id: row.id, code: row.name }));
    if (!list.some((row) => row.id === ODOO_KES_CURRENCY_ID)) list.unshift({ id: ODOO_KES_CURRENCY_ID, code: "KES" });
    return list;
  }

  /** The draft's Confirm button (account.payment.action_post); the caller checks the state is "posted". */
  async postPayment(id: number): Promise<OdooPaymentState> {
    this.assertPaymentsEnabled();
    // Only a draft is posted: a payment already posted (a timed-out earlier try, or Accounts pressing
    // Confirm in Odoo) is reported as it is, so the portal can catch up instead of failing for ever.
    const before = await this.paymentState(id);
    if (before.state !== "draft") return before;
    await this.execute(M.payment, "action_post", [[id]]);
    return this.paymentState(id);
  }

  async postNote({ model, resId, authorEmail, body }: OdooNoteInput): Promise<{ messageId: number; authorMatched: boolean }> {
    const note = { body, message_type: "comment", subtype_xmlid: "mail.mt_note" };
    // =ilike treats _ and % as wildcards: escape them so only this exact address matches.
    const email = authorEmail?.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`);
    const users = email
      ? await this.execute<Array<{ partner_id: [number, string] | false }>>(
          "res.users",
          "search_read",
          [[["share", "=", false], "|", ["login", "=ilike", email], ["email", "=ilike", email]]],
          { fields: ["partner_id"], limit: 1 }
        )
      : [];
    const partnerId = users[0]?.partner_id ? users[0].partner_id[0] : null;
    if (partnerId != null) {
      try {
        const messageId = await this.execute<number>(model, "message_post", [[resId]], { ...note, author_id: partnerId });
        return { messageId, authorMatched: true };
      } catch {
        // Odoo may refuse a note in another person's name; the text still names them, so post it as the portal.
      }
    }
    const messageId = await this.execute<number>(model, "message_post", [[resId]], note);
    return { messageId, authorMatched: false };
  }

  async cancelPayment(id: number): Promise<OdooPaymentState> {
    this.assertPaymentsEnabled();
    // Never cancel a posted payment: in Odoo that un-posts money Trinity really received.
    const before = await this.paymentState(id);
    if (before.state !== "draft") return before;
    await this.execute(M.payment, "action_cancel", [[id]]);
    return this.paymentState(id);
  }

  async findMpesaPayment(code: string): Promise<OdooMpesaPayment | null> {
    const rows = await this.execute<Array<{ id: number; ref: string | false; amount: number; date: string; state: string }>>(
      M.payment,
      "search_read",
      [
        [
          ["journal_id", "=", ODOO_MPESA_JOURNAL_ID],
          ["state", "=", "posted"],
          ["ref", "ilike", code],
        ],
      ],
      { fields: ["ref", "amount", "date", "state"], limit: 5 }
    );
    // Odoo's M-PESA refs look like "MP-<digits> - <payer> - <CODE>": only the last part is the code.
    const matches = rows.filter((row) => typeof row.ref === "string" && row.ref.trim().endsWith(` - ${code}`));
    if (matches.length > 1) throw new Error("This M-PESA code matches more than one Odoo payment.");
    const row = matches[0];
    return row
      ? { id: row.id, amount: Number(row.amount).toFixed(2), date: row.date, state: row.state, ref: String(row.ref).trim() }
      : null;
  }

  private hasEtimsNumber(value: string | number | false | null | undefined) {
    return (
      (typeof value === "number" && value > 0) ||
      (typeof value === "string" && value.trim() !== "" && value !== "0" && value !== "false")
    );
  }

  private validationMessageText(raw: string | false | Record<string, unknown> | null | undefined) {
    if (typeof raw === "string") return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!raw || typeof raw !== "object") return "";
    return Object.values(raw)
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const message = (entry as { message?: unknown }).message;
        return typeof message === "string" ? message : "";
      })
      .filter(Boolean)
      .join(" ");
  }

  /** Read a PDF binary from ir.attachment via JSON-RPC (API key works; web session auth does not). */
  private async readAttachmentPdf(attachmentId: number): Promise<Buffer> {
    const rows = await this.execute<Array<{ datas: string | false; name: string; mimetype: string }>>(
      "ir.attachment",
      "read",
      [[attachmentId], ["datas", "name", "mimetype"]]
    );
    const row = rows[0];
    if (!row || typeof row.datas !== "string" || !row.datas) {
      throw new Error(`Odoo attachment ${attachmentId} has no PDF data.`);
    }
    const bytes = Buffer.from(row.datas, "base64");
    if (bytes.subarray(0, 5).toString() !== "%PDF-") {
      throw new Error(`Odoo attachment ${row.name || attachmentId} was not a PDF.`);
    }
    return bytes;
  }

  /** Stable mail.template for a QWeb report — created once per client, reused across bookings. */
  private async ensureReportTemplate(reportName: string, reportId: number, modelId: number): Promise<number> {
    const cached = this.reportTemplateCache.get(reportName);
    if (cached != null) return cached;
    const templateName = `Trinity Portal: ${reportName}`;
    const existing = await this.execute<number[]>(
      "mail.template",
      "search",
      [[["name", "=", templateName]]],
      { limit: 1 }
    );
    if (existing[0]) {
      this.reportTemplateCache.set(reportName, existing[0]);
      return existing[0];
    }
    const templateId = await this.execute<number>("mail.template", "create", [
      {
        name: templateName,
        model_id: modelId,
        subject: "Portal document",
        body_html: "<p>.</p>",
        report_template_ids: [[6, 0, [reportId]]],
      },
    ]);
    this.reportTemplateCache.set(reportName, templateId);
    return templateId;
  }

  /**
   * Render a QWeb PDF through a reusable mail.template + compose wizard.
   * Odoo blocks remote `_render_qweb_pdf`, and API keys cannot open `/web/session/authenticate`.
   */
  private async renderReportPdf(reportName: string, model: string, resId: number): Promise<Buffer> {
    let reportId = this.reportIdCache.get(reportName);
    let modelId = this.modelIdCache.get(model);
    if (reportId == null || modelId == null) {
      const [reports, modelIds] = await Promise.all([
        reportId != null
          ? Promise.resolve([{ id: reportId }] as Array<{ id: number }>)
          : this.execute<Array<{ id: number }>>(
              "ir.actions.report",
              "search_read",
              [[["report_name", "=", reportName]]],
              { fields: ["id"], limit: 1 }
            ),
        modelId != null
          ? Promise.resolve([modelId] as number[])
          : this.execute<number[]>("ir.model", "search", [[["model", "=", model]]], { limit: 1 }),
      ]);
      reportId = reports[0]?.id;
      modelId = modelIds[0];
      if (reportId == null) throw new Error(`Odoo report ${reportName} was not found.`);
      if (modelId == null) throw new Error(`Odoo model ${model} was not found.`);
      this.reportIdCache.set(reportName, reportId);
      this.modelIdCache.set(model, modelId);
    }

    const templateId = await this.ensureReportTemplate(reportName, reportId, modelId);
    const composerId = await this.execute<number>("mail.compose.message", "create", [
      {
        model,
        res_ids: JSON.stringify([resId]),
        composition_mode: "comment",
        template_id: templateId,
      },
    ]);
    const composers = await this.execute<Array<{ attachment_ids: number[] }>>(
      "mail.compose.message",
      "read",
      [[composerId], ["attachment_ids"]]
    );
    const attachmentId = composers[0]?.attachment_ids?.[0] ?? null;
    if (attachmentId == null) throw new Error(`Odoo did not generate a PDF for ${reportName}.`);
    const bytes = await this.readAttachmentPdf(attachmentId);
    // Return the PDF immediately; attachment cleanup is best-effort and must not block booking.
    void this.execute("ir.attachment", "unlink", [[attachmentId]]).catch(() => undefined);
    return bytes;
  }

  /** Prefer the signed eTIMS PDF already attached to the move; otherwise render the invoice report. */
  private async renderEtimsInvoicePdf(invoiceId: number): Promise<Buffer> {
    const rows = await this.execute<Array<{ message_main_attachment_id: [number, string] | false }>>(
      "account.move",
      "read",
      [[invoiceId], ["message_main_attachment_id"]]
    );
    const attachment = rows[0]?.message_main_attachment_id;
    if (Array.isArray(attachment) && typeof attachment[0] === "number") {
      return this.readAttachmentPdf(attachment[0]);
    }
    return this.renderReportPdf("account.report_invoice_with_payments", "account.move", invoiceId);
  }

  private async readSale(id: number) {
    const rows = await this.execute<
      Array<{
        id: number;
        name: string;
        state: string;
        approval_status: string;
        invoice_ids: number[];
        picking_ids: number[];
      }>
    >(M.saleOrder, "read", [[id], ["name", "state", "approval_status", "invoice_ids", "picking_ids"]]);
    const row = rows[0];
    if (!row) throw new Error(`Odoo sales order ${id} was not found.`);
    return row;
  }

  private async readInvoice(id: number) {
    const rows = await this.execute<
      Array<{
        id: number;
        name: string;
        state: string;
        reviewed_by_id: [number, string] | false;
        approved_by_id: [number, string] | false;
        l10n_ke_oscu_invoice_number: string | false;
        l10n_ke_oscu_receipt_number: string | false;
        l10n_ke_validation_message: string | false;
      }>
    >("account.move", "read", [
      [id],
      [
        "name",
        "state",
        "reviewed_by_id",
        "approved_by_id",
        "l10n_ke_oscu_invoice_number",
        "l10n_ke_oscu_receipt_number",
        "l10n_ke_validation_message",
      ],
    ]);
    const row = rows[0];
    if (!row) throw new Error(`Odoo invoice ${id} was not found.`);
    return row;
  }

  private isDeliveryBookingWizard(answer: unknown): boolean {
    if (!answer || typeof answer !== "object") return false;
    const action = answer as { type?: unknown; res_model?: unknown };
    return action.type === "ir.actions.act_window" && action.res_model === "delivery.wizard";
  }

  /**
   * Trinity's Book Order button opens the Allocation Matrix (`delivery.wizard`) instead of
   * moving approval_status by itself. Fill every line at remaining qty and confirm — same as
   * Accounts pressing Confirm on that wizard with a full allocation.
   */
  private async completeDeliveryBookingWizard(saleOrderId: number) {
    const bookCtx = { active_id: saleOrderId, from_book_order: true, default_sale_order_id: saleOrderId };
    const defaults = await this.execute<Record<string, unknown>>(
      "delivery.wizard",
      "default_get",
      [["sale_order_id", "delivery_line_ids"]],
      { context: bookCtx }
    );
    const rawLines = Array.isArray(defaults.delivery_line_ids) ? defaults.delivery_line_ids : [];
    if (rawLines.length === 0) {
      throw new Error("Odoo opened the booking wizard but returned no delivery lines to allocate.");
    }
    const lines = rawLines.map((cmd) => {
      const vals =
        Array.isArray(cmd) && cmd.length >= 3 && cmd[2] && typeof cmd[2] === "object"
          ? (cmd[2] as Record<string, unknown>)
          : {};
      const qty = Number(vals.remaining_qty ?? vals.order_qty ?? 0);
      return [0, 0, { ...vals, delivery_qty: qty }];
    });
    const wizardId = await this.execute<number>(
      "delivery.wizard",
      "create",
      [{ sale_order_id: saleOrderId, delivery_line_ids: lines }],
      { context: bookCtx }
    );
    await this.execute("delivery.wizard", "action_confirm", [[wizardId]], { context: bookCtx });
  }

  /** True when this SO already has a non-cancelled OUT from the Allocation Matrix. */
  private async hasActiveFuelOutPicking(saleOrderId: number, salePickingIds: number[]) {
    const pickingIds = await this.resolvePickingIds(saleOrderId, salePickingIds);
    if (pickingIds.length === 0) return false;
    const picks = await this.execute<Array<{ id: number; state: string }>>("stock.picking", "read", [
      pickingIds,
      ["state"],
    ]);
    return picks.some((p) => p.state !== "cancel");
  }

  /**
   * Walk the fuel buttons this API user can press: send for approval, approve the quotation,
   * book (incl. Allocation Matrix wizard), submit to the CS manager, then approve and confirm.
   * Each call is skipped once Odoo has moved past that status.
   *
   * Important: confirming the Allocation Matrix can flip `state` to `sale` while leaving
   * `approval_status` as `hod_approved`. A naive loop would book again and create a second OUT.
   */
  private async advanceFuelOrder(saleOrderId: number) {
    // Reuse the post-step read as the next loop's input — saves one sale.order read per workflow step.
    let order = await this.readSale(saleOrderId);
    let deliveryBooked = await this.hasActiveFuelOutPicking(saleOrderId, order.picking_ids);
    for (let step = 0; step < 8; step += 1) {
      if (order.state === "cancel") {
        throw new Error(`Odoo quotation ${order.name} is cancelled, so it cannot be booked.`);
      }
      if (order.approval_status === "approved" && (order.state === "sale" || order.state === "done")) return order;
      const before = `${order.state}:${order.approval_status}`;
      // Do not auto-submit or HOD-approve during booking (Phase 1 Decision 3).
      if (
        order.approval_status === "draft" ||
        order.approval_status === "pending_hod" ||
        order.approval_status === "cancelled" ||
        order.approval_status === "rejected"
      ) {
        throw new QuotationApprovalRequiredError(order.name, order.approval_status);
      }
      let method: string | null = null;
      if (order.approval_status === "hod_approved" || order.approval_status === "hold") method = "action_book_order";
      else if (order.approval_status === "order_booking" || order.approval_status === "cs_review") {
        method = "action_submit_to_hod_marketing";
      } else if (order.approval_status === "pending_hod_marketing") method = "action_hod_marketing_approve";
      if (!method) {
        throw new Error(`Odoo left ${order.name} in “${order.approval_status}”, which the portal cannot move.`);
      }

      // Already allocated once — never open/confirm the Allocation Matrix again.
      if (method === "action_book_order" && deliveryBooked) {
        const mid = await this.readSale(saleOrderId);
        if (mid.approval_status === "hod_approved" || mid.approval_status === "hold") {
          throw new Error(
            `Odoo left ${order.name} in “${mid.approval_status}” after booking created a delivery. Ask Accounts to advance the quotation past Order Booking.`
          );
        }
        order = mid;
        continue;
      }

      const answer = await this.execute<unknown>(M.saleOrder, method, [[saleOrderId]]);
      if (this.isDeliveryBookingWizard(answer)) {
        if (!deliveryBooked) {
          await this.completeDeliveryBookingWizard(saleOrderId);
          deliveryBooked = true;
        }
      } else if (method === "action_book_order") {
        // Some builds return true with no window; if still stuck, run the Allocation Matrix
        // directly (needed once the receipt payment is linked as a customer prepayment).
        const mid = await this.readSale(saleOrderId);
        if (`${mid.state}:${mid.approval_status}` === before && !deliveryBooked) {
          try {
            await this.completeDeliveryBookingWizard(saleOrderId);
            deliveryBooked = true;
          } catch (wizardError) {
            throw new Error(
              `Odoo did not move ${order.name} when ${method} ran (still ${order.approval_status}).${odooAnswerText(answer)}` +
                (wizardError instanceof Error ? ` Wizard: ${wizardError.message}` : "")
            );
          }
        }
      }
      const after = await this.readSale(saleOrderId);
      if (!deliveryBooked) {
        deliveryBooked = await this.hasActiveFuelOutPicking(saleOrderId, after.picking_ids);
      }
      if (`${after.state}:${after.approval_status}` === before) {
        throw new Error(`Odoo did not move ${order.name} when ${method} ran (still ${order.approval_status}).${odooAnswerText(answer)}`);
      }
      order = after;
    }
    return order;
  }

  /** Trinity fuel OUT pickings usually sit on sale.delivery.line, not sale.order.picking_ids. */
  private async resolvePickingIds(saleOrderId: number, salePickingIds: number[]) {
    const ids = [...salePickingIds];
    const deliveryLines = await this.execute<Array<{ picking_id: [number, string] | false }>>(
      "sale.delivery.line",
      "search_read",
      [[["sale_order_id", "=", saleOrderId]]],
      { fields: ["picking_id"], limit: 40 }
    );
    for (const line of deliveryLines) {
      if (Array.isArray(line.picking_id) && typeof line.picking_id[0] === "number") {
        ids.push(line.picking_id[0]);
      }
    }
    return [...new Set(ids)];
  }

  private productKindFromOdooName(productName: string): "PMS" | "AGO" | null {
    const upper = productName.toUpperCase();
    if (/\bPMS\b|PMSL001/.test(upper)) return "PMS";
    if (/\bAGO\b|AGOL001/.test(upper)) return "AGO";
    return null;
  }

  /**
   * Apply Is Depot + Vol @20 + Bill of Lading on an existing OUT picking (verified field map 2026-12-09).
   */
  private async applyKpcDetailsToPicking(
    pickingId: number,
    lines: ProcessKpcDeliveryInput["lines"],
    billOfLading?: ProcessKpcDeliveryInput["billOfLading"]
  ) {
    await this.execute("stock.picking", "write", [
      [pickingId],
      {
        is_depot: true,
        // UI label "Is VOL @20" — reveals Vol @20 on operations
        is_volume_obs: true,
        // Companion flag used by Trinity delivery constraints alongside shipped_at_20
        is_volume_20: true,
      },
    ]);

    const moves = await this.execute<
      Array<{
        id: number;
        product_id: [number, string] | false;
        product_uom_qty: number;
        vol_at_20: number;
        shipped_at_20: number;
      }>
    >("stock.move", "search_read", [[["picking_id", "=", pickingId]]], {
      fields: ["product_id", "product_uom_qty", "vol_at_20", "shipped_at_20"],
      limit: 40,
    });

    const byMove = new Map(lines.filter((l) => l.moveId != null).map((l) => [l.moveId!, l]));
    const byProduct = new Map(lines.map((l) => [l.product, l]));
    const updates: Array<{ moveId: number; shipped: number; ordered: number; kind: string | null }> = [];

    for (const move of moves) {
      const productName = Array.isArray(move.product_id) ? move.product_id[1] : "";
      const kind = this.productKindFromOdooName(productName);
      const input = byMove.get(move.id) ?? (kind ? byProduct.get(kind) : undefined);
      if (!input) continue;
      const shipped = Number(input.volAt20);
      const ordered = Number(move.product_uom_qty) || 0;
      if (!(shipped > 0)) throw new Error(`Vol @20 must be greater than zero for ${kind ?? `move ${move.id}`}.`);
      if (!(ordered > 0)) throw new Error(`Ordered qty missing on move ${move.id} (${kind ?? productName}).`);
      updates.push({ moveId: move.id, shipped, ordered, kind });
    }

    // Parallel line writes — sequential RPC was much slower than doing the same steps in the Odoo UI.
    await Promise.all(
      updates.map(async ({ moveId, shipped, ordered }) => {
        await this.execute("stock.move", "write", [
          [moveId],
          {
            vol_at_20: ordered,
            shipped_at_20: shipped,
          },
        ]);
        const moveLines = await this.execute<Array<{ id: number }>>("stock.move.line", "search_read", [[["move_id", "=", moveId]]], {
          fields: ["id"],
          limit: 20,
        });
        await Promise.all(
          moveLines.map((ml) => this.execute("stock.move.line", "write", [[ml.id], { qty_done: ordered }]))
        );
      })
    );

    const totalShipped = updates.reduce((s, u) => s + u.shipped, 0);
    const totalOrdered = updates.reduce((s, u) => s + u.ordered, 0);

    if (totalShipped <= 0) {
      throw new Error("No matching delivery lines were updated with Vol @20. Check PMS/AGO mapping on the Odoo picking.");
    }

    const pickingWrite: Record<string, unknown> = {
      v_obs: totalShipped,
      volume: totalShipped,
    };
    if (billOfLading?.bytes?.length) {
      pickingWrite.mandatory_document = billOfLading.bytes.toString("base64");
      pickingWrite.mandatory_document_name = billOfLading.fileName.slice(0, 200);
    }
    await this.execute("stock.picking", "write", [[pickingId], pickingWrite]);

    const verify = await this.execute<
      Array<{ is_depot: boolean; is_volume_obs: boolean; mandatory_document_name: string | false; state: string; name: string }>
    >("stock.picking", "read", [[pickingId], ["is_depot", "is_volume_obs", "mandatory_document_name", "state", "name"]]);
    const row = verify[0];
    if (!row?.is_depot || !row.is_volume_obs) {
      throw new Error(`Odoo did not keep Is Depot / Vol @20 flags on ${row?.name ?? pickingId}.`);
    }
    if (billOfLading?.bytes?.length && !row.mandatory_document_name) {
      throw new Error(`Odoo did not store the Bill of Lading on ${row.name}.`);
    }
    const moveCheck = await this.execute<
      Array<{ id: number; vol_at_20: number; shipped_at_20: number }>
    >("stock.move", "search_read", [[["picking_id", "=", pickingId]]], {
      fields: ["vol_at_20", "shipped_at_20"],
      limit: 40,
    });
    const volWritten = moveCheck.reduce((s, m) => s + (Number(m.vol_at_20) || 0), 0);
    const shippedWritten = moveCheck.reduce((s, m) => s + (Number(m.shipped_at_20) || 0), 0);
    if (Math.abs(volWritten - totalOrdered) > 0.001) {
      throw new Error(`Odoo vol_at_20 read-back (${volWritten}) does not match ordered total (${totalOrdered}).`);
    }
    if (Math.abs(shippedWritten - totalShipped) > 0.001) {
      throw new Error(`Odoo shipped_at_20 read-back (${shippedWritten}) does not match submitted Vol @20 (${totalShipped}).`);
    }
  }

  /** Sales HOD send + approve on custom delivery approval workflow. */
  private async approveFuelPicking(pickingId: number) {
    const readState = async () => {
      const rows = await this.execute<Array<{ state: string; name: string }>>("stock.picking", "read", [[pickingId], ["state", "name"]]);
      return rows[0];
    };
    let pick = await readState();
    if (!pick) throw new Error(`Odoo delivery ${pickingId} was not found.`);
    if (pick.state === "done" || pick.state === "cancel") return;
    if (pick.state === "assigned" || pick.state === "confirmed") {
      await this.execute("stock.picking", "action_send_for_approval", [[pickingId]]);
      pick = await readState();
    }
    if (pick?.state === "waiting_approval") {
      await this.execute("stock.picking", "action_approve_picking", [[pickingId]]);
      pick = await readState();
    }
    if (pick?.state !== "approved" && pick?.state !== "done") {
      throw new Error(`Odoo delivery ${pick?.name ?? pickingId} is “${pick?.state ?? "unknown"}” after Sales HOD approval (expected approved).`);
    }
  }

  /**
   * Stock Accountant validation — outgoing transfers require state approved before button_validate.
   */
  private async validateFuelPicking(pickingId: number) {
    const picks = await this.execute<Array<{ id: number; state: string; name: string; move_line_ids: number[] }>>(
      "stock.picking",
      "read",
      [[pickingId], ["state", "name", "move_line_ids"]]
    );
    const pick = picks[0];
    if (!pick) throw new Error(`Odoo delivery ${pickingId} was not found.`);
    if (pick.state === "done" || pick.state === "cancel") return;
    if (pick.state !== "approved") {
      throw new Error(`Odoo delivery ${pick.name} must be approved before validate (currently “${pick.state}”).`);
    }

    let answer: unknown = await this.execute("stock.picking", "button_validate", [[pickingId]]);
    for (let step = 0; step < 4; step += 1) {
      if (!answer || answer === true) break;
      if (typeof answer !== "object") break;
      const action = answer as { type?: unknown; res_model?: unknown; res_id?: unknown; context?: Record<string, unknown> };
      if (action.type !== "ir.actions.act_window" || typeof action.res_model !== "string") break;
      const wizardModel = action.res_model;
      const ctx = { ...(action.context ?? {}), active_id: pickingId, active_ids: [pickingId] };
      let wizardId = typeof action.res_id === "number" ? action.res_id : null;
      if (wizardId == null) {
        const defaults = await this.execute<Record<string, unknown>>(wizardModel, "default_get", [[]], { context: ctx });
        wizardId = await this.execute<number>(wizardModel, "create", [defaults], { context: ctx });
      }
      if (wizardModel === "stock.backorder.confirmation") {
        answer = await this.execute(wizardModel, "process_cancel_backorder", [[wizardId]], { context: ctx });
      } else if (wizardModel === "confirm.stock.sms") {
        answer = await this.execute(wizardModel, "dont_send_sms", [[wizardId]], { context: ctx });
      } else {
        throw new Error(`Odoo asked for “${wizardModel}” while validating ${pick.name}, which the portal cannot complete.`);
      }
    }

    const after = await this.execute<Array<{ state: string; name: string }>>("stock.picking", "read", [[pickingId], ["state", "name"]]);
    if (after[0]?.state !== "done") {
      throw new Error(`Odoo delivery ${after[0]?.name || pickingId} is still “${after[0]?.state ?? "unknown"}” after validate.`);
    }
  }

  private async postFuelInvoice(invoiceId: number) {
    let invoice = await this.readInvoice(invoiceId);
    if (invoice.state === "posted") return invoice;
    if (!invoice.reviewed_by_id) await this.execute("account.move", "action_trinity_review", [[invoiceId]]);
    invoice = await this.readInvoice(invoiceId);
    if (!invoice.approved_by_id) await this.execute("account.move", "action_trinity_approve", [[invoiceId]]);
    invoice = await this.readInvoice(invoiceId);
    if (invoice.state !== "posted") await this.execute("account.move", "action_post", [[invoiceId]]);
    return this.readInvoice(invoiceId);
  }

  /** Open the Send wizard with “Send to eTIMS” checked and confirm — required; posting alone does not register with KRA. */
  private async sendInvoicesToEtims(invoiceIds: number[]) {
    if (invoiceIds.length === 0) return;
    const pending: number[] = [];
    for (const invoiceId of invoiceIds) {
      const invoice = await this.readInvoice(invoiceId);
      if (!this.hasEtimsNumber(invoice.l10n_ke_oscu_invoice_number)) pending.push(invoiceId);
    }
    if (pending.length === 0) return;

    const ctx = { active_ids: pending, active_model: "account.move" };
    const wizardId = await this.execute<number>(
      "account.move.send",
      "create",
      [
        {
          move_ids: [[6, 0, pending]],
          l10n_ke_checkbox_oscu: true,
          checkbox_send_mail: false,
          checkbox_download: false,
        },
      ],
      { context: ctx }
    );
    await this.execute("account.move.send", "action_send_and_print", [[wizardId]], { context: ctx });
  }

  /**
   * Booking docs: sale order + loading order only.
   * Gate pass is printed after the delivery is validated (done) during KPC processing.
   */
  private async renderBookingDocs(
    saleOrderId: number,
    orderName: string,
    pickingId: number | null
  ): Promise<{ documents: OdooOrderDocument[]; documentError: string | null }> {
    const documents: OdooOrderDocument[] = [];
    const problems: string[] = [];
    const jobs: Array<{ kind: OdooOrderDocument["kind"]; run: () => Promise<Buffer>; fileName: string }> = [
      {
        kind: "sale-order",
        fileName: `Sale-order-${orderName}.pdf`,
        run: () => this.renderReportPdf("delivery_report.sale_order_report", "sale.order", saleOrderId),
      },
    ];
    if (pickingId != null) {
      jobs.push({
        kind: "loading-order",
        fileName: `Loading-order-${orderName}.pdf`,
        run: () => this.renderReportPdf("delivery_report.loading_order_report", "stock.picking", pickingId),
      });
    } else {
      problems.push("Odoo has not created the delivery yet, so the loading order is not ready.");
    }
    // Sale order + loading order PDFs are independent — render together.
    const results = await Promise.all(
      jobs.map(async (job) => {
        try {
          return { ok: true as const, kind: job.kind, fileName: job.fileName, bytes: await job.run() };
        } catch (error) {
          return {
            ok: false as const,
            problem: error instanceof Error ? error.message : String(error),
          };
        }
      })
    );
    for (const result of results) {
      if (result.ok) documents.push({ kind: result.kind, fileName: result.fileName, bytes: result.bytes });
      else problems.push(result.problem);
    }
    return { documents, documentError: problems.length ? problems.join(" ") : null };
  }

  /** Gate pass PDF — only valid once the delivery picking is done. */
  private async renderGatePassDoc(
    orderName: string,
    pickingId: number
  ): Promise<{ document: OdooOrderDocument | null; error: string | null }> {
    try {
      const bytes = await this.renderReportPdf("delivery_report.gate_pass_report", "stock.picking", pickingId);
      return {
        document: { kind: "gate-pass", fileName: `Gate-pass-${orderName}.pdf`, bytes },
        error: null,
      };
    } catch (error) {
      return { document: null, error: error instanceof Error ? error.message : String(error) };
    }
  }

  /** Public backfill for portal docs when a KPC run validated the OUT but skipped publishing the PDF. */
  async fetchGatePassPdf(pickingId: number, orderName: string): Promise<OdooOrderDocument | null> {
    const gate = await this.renderGatePassDoc(orderName, pickingId);
    if (!gate.document && gate.error) throw new Error(gate.error);
    return gate.document;
  }

  /**
   * Invoice + eTIMS always use ordered litres (Evan / finance policy).
   * Depot Vol @20 lives on shipped_at_20 for ops reporting only.
   */
  private async invoiceAndEtims(saleOrderId: number): Promise<PaidOrderFulfillment> {
    let order = await this.readSale(saleOrderId);
    const activeInvoiceIds = async () => {
      const ids = (await this.readSale(saleOrderId)).invoice_ids;
      if (ids.length === 0) return [] as number[];
      const rows = await this.execute<Array<{ id: number; state: string }>>("account.move", "read", [
        ids,
        ["state"],
      ]);
      return rows.filter((r) => r.state !== "cancel").map((r) => r.id);
    };

    if ((await activeInvoiceIds()).length === 0) {
      const wizardId = await this.execute<number>("sale.advance.payment.inv", "create", [
        {
          advance_payment_method: "delivered",
          sale_order_ids: [[6, 0, [saleOrderId]]],
        },
      ]);
      await this.execute("sale.advance.payment.inv", "create_invoices", [[wizardId]]);
      order = await this.readSale(saleOrderId);
    }

    let invoiceIds = await activeInvoiceIds();
    if (invoiceIds.length === 0) throw new Error(`Odoo confirmed ${order.name} but did not create an invoice.`);

    // Duplicate booking can leave two posted invoices for the same litres; eTIMS then rejects
    // "Sent quantities and customer invoice do not correspond". Keep the newest, cancel extras.
    if (invoiceIds.length > 1) {
      const ranked = await this.execute<Array<{ id: number; create_date: string; state: string }>>(
        "account.move",
        "read",
        [invoiceIds, ["create_date", "state"]]
      );
      ranked.sort((a, b) => String(b.create_date).localeCompare(String(a.create_date)));
      const keepId = ranked[0]?.id;
      for (const row of ranked.slice(1)) {
        try {
          if (row.state === "posted") await this.execute("account.move", "button_draft", [[row.id]]);
          await this.execute("account.move", "button_cancel", [[row.id]]);
        } catch {
          /* best-effort — eTIMS may still fail if cancel is blocked */
        }
      }
      invoiceIds = keepId != null ? [keepId] : await activeInvoiceIds();
    }

    for (const id of invoiceIds) {
      await this.postFuelInvoice(id);
    }
    await this.sendInvoicesToEtims(invoiceIds);

    // Poll eTIMS tightly: check immediately, then 1s cadence (was 8×2.5s of idle sleep).
    let invoices = await Promise.all(invoiceIds.map((id) => this.readInvoice(id)));
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (invoices.every((inv) => this.hasEtimsNumber(inv.l10n_ke_oscu_invoice_number))) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      invoices = await Promise.all(invoiceIds.map((id) => this.readInvoice(id)));
      if (attempt === 3 || attempt === 7) {
        await this.sendInvoicesToEtims(invoiceIds);
      }
    }

    const primary =
      invoices.find((inv) => this.hasEtimsNumber(inv.l10n_ke_oscu_invoice_number)) ?? invoices[0];
    const invoiceId = primary.id;
    const etimsInvoiceNumber = this.hasEtimsNumber(primary.l10n_ke_oscu_invoice_number)
      ? String(primary.l10n_ke_oscu_invoice_number)
      : null;
    const etimsReceiptNumber = this.hasEtimsNumber(primary.l10n_ke_oscu_receipt_number)
      ? String(primary.l10n_ke_oscu_receipt_number)
      : null;

    const documents: OdooOrderDocument[] = [];
    const problems: string[] = [];
    if (etimsInvoiceNumber) {
      try {
        documents.push({
          kind: "etims-invoice",
          fileName: `eTIMS-${primary.name || invoiceId}.pdf`,
          bytes: await this.renderEtimsInvoicePdf(invoiceId),
        });
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
    }
    for (const inv of invoices) {
      if (this.hasEtimsNumber(inv.l10n_ke_oscu_invoice_number)) continue;
      const validation = this.validationMessageText(
        inv.l10n_ke_validation_message as string | false | Record<string, unknown>
      );
      if (validation) problems.push(`${inv.name}: ${validation}`);
    }
    if (!etimsInvoiceNumber && problems.every((p) => !/eTIMS|KRA|quantit/i.test(p))) {
      problems.push("KRA has not returned an eTIMS invoice number yet.");
    }

    return {
      approvalStatus: order.approval_status,
      saleState: order.state,
      invoiceId,
      invoiceNumber: primary.name || null,
      pickingId: null,
      etimsInvoiceNumber,
      etimsReceiptNumber,
      documents,
      documentError: problems.length ? problems.join(" ") : null,
    };
  }

  /** Book SO + create delivery; return sale order + loading order only (no gate pass / validate / invoice). */
  async bookFuelOrder(saleOrderId: number): Promise<BookedFuelOrder> {
    const previousTimeout = this.timeoutMs;
    this.timeoutMs = 180_000;
    try {
      const order = await this.advanceFuelOrder(saleOrderId);
      if (order.approval_status !== "approved") {
        throw new Error(`Odoo did not confirm ${order.name}. It is still “${order.approval_status}”.`);
      }
      const pickingIds = await this.resolvePickingIds(saleOrderId, order.picking_ids);
      const pickingId = pickingIds[0] ?? null;
      const ops = await this.renderBookingDocs(saleOrderId, order.name, pickingId);
      return {
        approvalStatus: order.approval_status,
        saleState: order.state,
        pickingId,
        documents: ops.documents,
        documentError: ops.documentError,
      };
    } finally {
      this.timeoutMs = previousTimeout;
    }
  }

  /**
   * Cancel sibling OUTs left by a double Allocation Matrix confirm so only one delivery
   * reserves stock / feeds the invoice qty check for eTIMS.
   */
  private async cancelSiblingFuelOutPickings(saleOrderId: number, keepPickingId: number, salePickingIds: number[]) {
    const pickingIds = await this.resolvePickingIds(saleOrderId, salePickingIds);
    const extras = pickingIds.filter((id) => id !== keepPickingId);
    if (extras.length === 0) return;
    const picks = await this.execute<Array<{ id: number; name: string; state: string }>>(
      "stock.picking",
      "read",
      [extras, ["name", "state"]]
    );
    for (const pick of picks) {
      // Keep returns / internal moves; only cancel duplicate customer OUTs.
      if (!/\/OUT\//i.test(pick.name)) continue;
      if (pick.state === "done" || pick.state === "cancel") continue;
      try {
        await this.execute("stock.picking", "action_cancel", [[pick.id]]);
      } catch (error) {
        throw new Error(
          `Odoo has extra delivery ${pick.name} on this order and it could not be cancelled before KPC processing.` +
            (error instanceof Error ? ` ${error.message}` : "")
        );
      }
    }
  }

  /** Depot-submitted KPC details → approve → validate → gate pass → invoice → eTIMS. */
  async processKpcDelivery(input: ProcessKpcDeliveryInput): Promise<PaidOrderFulfillment> {
    const previousTimeout = this.timeoutMs;
    this.timeoutMs = 180_000;
    const progress = async (stage: KpcDeliveryProgressStage) => {
      await input.onProgress?.(stage);
    };
    try {
      await progress("UPDATE_ODOO");
      const order = await this.readSale(input.saleOrderId);
      const pickingIds = await this.resolvePickingIds(input.saleOrderId, order.picking_ids);
      const pickingId = input.pickingId ?? pickingIds[0] ?? null;
      if (pickingId == null) {
        throw new Error(`Odoo has no delivery for ${order.name} to process KPC details against.`);
      }
      if (!pickingIds.includes(pickingId) && pickingIds.length > 0) {
        throw new Error(`Delivery ${pickingId} does not belong to sale order ${order.name}.`);
      }

      await this.cancelSiblingFuelOutPickings(input.saleOrderId, pickingId, order.picking_ids);

      const pick = await this.execute<Array<{ state: string; name: string }>>("stock.picking", "read", [
        [pickingId],
        ["state", "name"],
      ]);
      if (pick[0]?.state !== "done") {
        await this.applyKpcDetailsToPicking(pickingId, input.lines, input.billOfLading);
        await progress("HOD_APPROVAL");
        await this.approveFuelPicking(pickingId);
        await progress("VALIDATE");
        await this.validateFuelPicking(pickingId);
      }

      await progress("INVOICE_ETIMS");
      const invoiced = await this.invoiceAndEtims(input.saleOrderId);
      await progress("PUBLISH");
      const gate = await this.renderGatePassDoc(order.name, pickingId);
      const documents: OdooOrderDocument[] = [
        ...invoiced.documents,
        ...(gate.document ? [gate.document] : []),
        ...(input.billOfLading?.bytes?.length
          ? [
              {
                kind: "bill-of-lading" as const,
                fileName: input.billOfLading.fileName,
                bytes: input.billOfLading.bytes,
              },
            ]
          : []),
      ];
      const documentError =
        [invoiced.documentError, gate.error].filter(Boolean).join(" ") || null;
      return {
        ...invoiced,
        pickingId,
        documents,
        documentError,
      };
    } finally {
      this.timeoutMs = previousTimeout;
    }
  }

  /**
   * @deprecated Legacy all-in-one path. New bookings use bookFuelOrder; depot KPC uses processKpcDelivery.
   * Still used only to resume orders that already completed validation historically.
   */
  async fulfillPaidOrder(saleOrderId: number): Promise<PaidOrderFulfillment> {
    const booked = await this.bookFuelOrder(saleOrderId);
    const order = await this.readSale(saleOrderId);
    if (order.invoice_ids.length > 0) {
      const invoiced = await this.invoiceAndEtims(saleOrderId);
      return {
        ...invoiced,
        documents: [...booked.documents, ...invoiced.documents],
        documentError: [booked.documentError, invoiced.documentError].filter(Boolean).join(" ") || null,
      };
    }
    // Do not auto-validate with ordered litres anymore — require processKpcDelivery.
    return {
      approvalStatus: booked.approvalStatus,
      saleState: booked.saleState,
      invoiceId: null,
      invoiceNumber: null,
      pickingId: booked.pickingId,
      etimsInvoiceNumber: null,
      etimsReceiptNumber: null,
      documents: booked.documents,
      documentError:
        booked.documentError ??
        "Delivery must be processed with KPC Vol @20 from the depot portal (Bill of Lading optional).",
    };
  }

  /**
   * Physical PMS/AGO litres at a loading warehouse stock location.
   * Resolves the warehouse source location (via quant External ID) and sums stock.quant rows
   * for the LOCAL product variants under that location.
   *
   * Verified Odoo fields (stock.quant):
   * - quantity → total on-hand (physical)
   * - reserved_quantity → reserved against transfers
   * - available_quantity → on-hand not reserved (quantity − reserved_quantity)
   *
   * Does not use forecasted / incoming qty. Does not invent capacities.
   */
  async getFuelOnHandAtWarehouse(warehouseKey: string): Promise<{
    pmsLitres: number;
    agoLitres: number;
    pmsAvailableLitres: number;
    agoAvailableLitres: number;
    pmsReservedLitres: number;
    agoReservedLitres: number;
    locationId: number;
    retrievedAt: string;
  }> {
    const warehouse = LOADING_WAREHOUSES[warehouseKey];
    if (!warehouse) throw new Error(`Unknown warehouse key: ${warehouseKey}`);
    const sourceExternalId =
      warehouse.sourceLocation.odooLocationExternalId ||
      ACTIVE_SOURCE_LOCATION_EXTERNAL_IDS[warehouseKey as keyof typeof ACTIVE_SOURCE_LOCATION_EXTERNAL_IDS];
    if (!sourceExternalId) throw new Error(`No source location mapped for ${warehouseKey}.`);

    const locationId = await this.resolveSourceLocationId(sourceExternalId);
    const [pmsProductId, agoProductId] = await Promise.all([
      this.productId("PMS"),
      this.productId("AGO"),
    ]);

    const quants = await this.execute<
      Array<{
        product_id: [number, string];
        quantity: number;
        reserved_quantity: number;
        /** Odoo may return false when the computed field is empty. */
        available_quantity: number | false | null;
      }>
    >(
      M.stockQuant,
      "search_read",
      [
        [
          ["location_id", "child_of", locationId],
          ["product_id", "in", [pmsProductId, agoProductId]],
        ],
      ],
      { fields: ["product_id", "quantity", "reserved_quantity", "available_quantity"], limit: 200 }
    );

    let pmsLitres = 0;
    let agoLitres = 0;
    let pmsReservedLitres = 0;
    let agoReservedLitres = 0;
    let pmsAvailableLitres = 0;
    let agoAvailableLitres = 0;
    for (const row of quants) {
      const productId = row.product_id?.[0];
      const qty = Number(row.quantity) || 0;
      const reserved = Number(row.reserved_quantity) || 0;
      // Prefer Odoo's computed available_quantity; fall back to quantity − reserved.
      const available =
        row.available_quantity != null && row.available_quantity !== false
          ? Number(row.available_quantity) || 0
          : qty - reserved;
      if (productId === pmsProductId) {
        pmsLitres += qty;
        pmsReservedLitres += reserved;
        pmsAvailableLitres += available;
      }
      if (productId === agoProductId) {
        agoLitres += qty;
        agoReservedLitres += reserved;
        agoAvailableLitres += available;
      }
    }

    return {
      pmsLitres,
      agoLitres,
      pmsAvailableLitres,
      agoAvailableLitres,
      pmsReservedLitres,
      agoReservedLitres,
      locationId,
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Litres already reserved on outgoing moves for a sale order (by origin name).
   * Used so a booking recheck does not treat this order's own reservation as unavailable.
   *
   * Trinity Odoo 17 has no `reserved_availability` on stock.move — use move demand
   * (`quantity` / `product_uom_qty`) on open outgoing pickings instead.
   */
  async getSaleOrderReservedFuelLitres(saleOrderName: string): Promise<{ pms: number; ago: number }> {
    const [pmsProductId, agoProductId] = await Promise.all([this.productId("PMS"), this.productId("AGO")]);
    const picks = await this.execute<Array<{ id: number }>>(
      "stock.picking",
      "search_read",
      [[["origin", "=", saleOrderName], ["picking_type_code", "=", "outgoing"], ["state", "not in", ["cancel", "done"]]]],
      { fields: ["id"], limit: 20 }
    );
    if (picks.length === 0) return { pms: 0, ago: 0 };
    const moves = await this.execute<
      Array<{ product_id: [number, string]; product_uom_qty: number; quantity: number; availability?: number; state: string }>
    >("stock.move", "search_read", [[["picking_id", "in", picks.map((p) => p.id)], ["product_id", "in", [pmsProductId, agoProductId]]]], {
      fields: ["product_id", "product_uom_qty", "quantity", "availability", "state"],
      limit: 40,
    });
    let pms = 0;
    let ago = 0;
    for (const move of moves) {
      const reserved =
        move.availability != null
          ? Number(move.availability) || 0
          : Number(move.quantity) || Number(move.product_uom_qty) || 0;
      if (move.product_id?.[0] === pmsProductId) pms += reserved;
      if (move.product_id?.[0] === agoProductId) ago += reserved;
    }
    return { pms, ago };
  }
}
