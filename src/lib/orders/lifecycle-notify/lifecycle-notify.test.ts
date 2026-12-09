import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ORDER_LIFECYCLE_EVENT_TYPES,
  backoffMs,
  buildLifecyclePayload,
  eventTypeForStatus,
  isValidEmail,
  litresByProduct,
  orderUrls,
  renderLifecycleEmail,
  resolveOrderNotifyRecipients,
  subjectForEvent,
} from "./index";
import type { LifecyclePayload, OrderLifecycleEventType } from "./types";

process.env.NEXTAUTH_URL = "https://portal.test";

const basePayload = (over: Partial<LifecyclePayload> = {}): LifecyclePayload => ({
  orderReference: "DO-2026-000100",
  dealerName: "ABC Dealers Ltd",
  stationName: "Mumias Station",
  amountDue: "1000.00",
  occurredAt: "2026-12-09T10:00:00.000Z",
  ...over,
});

describe("lifecycle event map + subjects", () => {
  it("maps production statuses to email event types (coverage matrix)", () => {
    assert.equal(eventTypeForStatus("SUBMITTED"), "ORDER_SUBMITTED");
    assert.equal(eventTypeForStatus("ODOO_SYNC_PENDING"), "ODOO_SYNC_PENDING");
    assert.equal(eventTypeForStatus("QUOTATION_READY"), "QUOTATION_READY");
    assert.equal(eventTypeForStatus("ODOO_SYNC_FAILED"), "ODOO_SYNC_FAILED");
    assert.equal(eventTypeForStatus("PFI_ISSUED"), "PFI_ISSUED");
    assert.equal(eventTypeForStatus("AWAITING_PAYMENT"), "AWAITING_PAYMENT");
    assert.equal(eventTypeForStatus("PAYMENT_VERIFICATION"), "PAYMENT_VERIFICATION");
    assert.equal(eventTypeForStatus("PAYMENT_CONFIRMED"), "ORDER_FULLY_FUNDED");
    assert.equal(eventTypeForStatus("ORDER_BOOKED"), "ORDER_BOOKED");
    assert.equal(eventTypeForStatus("DEPOT_DOCS_RECEIVED"), "DEPOT_DOCS_RECEIVED");
    assert.equal(eventTypeForStatus("IN_TRANSIT"), "IN_TRANSIT");
    assert.equal(eventTypeForStatus("DELIVERED"), "DELIVERED");
    assert.equal(eventTypeForStatus("CLOSED"), "CLOSED");
  });

  it("reserves cancel/reject/amend/exception types without inventing writers", () => {
    assert.equal(eventTypeForStatus("CANCELLED"), "ORDER_CANCELLED");
    assert.equal(eventTypeForStatus("REJECTED"), "ORDER_REJECTED");
    assert.equal(eventTypeForStatus("REQUIRES_AMENDMENT"), "ORDER_AMENDED");
    assert.equal(eventTypeForStatus("STOCK_EXCEPTION"), "STOCK_EXCEPTION");
    assert.ok(ORDER_LIFECYCLE_EVENT_TYPES.includes("ORDER_CANCELLED"));
  });

  it("builds TRI | … | reference subjects for every event type", () => {
    for (const type of ORDER_LIFECYCLE_EVENT_TYPES) {
      const subject = subjectForEvent(type, "DO-1");
      assert.match(subject, /^TRI \| .+ \| DO-1$/);
    }
  });

  it("uses 1m → 5m → 15m → 1h backoff steps", () => {
    assert.equal(backoffMs(1), 60_000);
    assert.equal(backoffMs(2), 5 * 60_000);
    assert.equal(backoffMs(3), 15 * 60_000);
    assert.equal(backoffMs(4), 60 * 60_000);
  });
});

describe("lifecycle templates (scenarios 2, 11, 12)", () => {
  it("renders staff vs dealer links and hides internal-only fields from dealers", () => {
    const payload = basePayload({
      confirmedTotal: "500.00",
      waitingTotal: "200.00",
      odooPaymentName: "PAY/001",
      note: "Internal review note",
      fromLabel: "Awaiting payment",
      toLabel: "Payment under verification",
    });
    const staff = renderLifecycleEmail({
      type: "PAYMENT_CONFIRMATION_SUBMITTED",
      orderId: "ord1",
      payload,
      kind: "INTERNAL",
    });
    const dealer = renderLifecycleEmail({
      type: "PAYMENT_CONFIRMATION_SUBMITTED",
      orderId: "ord1",
      payload,
      kind: "DEALER",
    });
    assert.match(staff.html, /href="https:\/\/portal\.test\/intelligence\/retail\/orders\/ord1"/);
    assert.match(dealer.html, /href="https:\/\/portal\.test\/dealer\/orders\/ord1"/);
    assert.match(staff.html, /Confirmed total/);
    assert.ok(!dealer.html.includes("Confirmed total"));
    assert.ok(!dealer.html.includes("PAY/001"));
    assert.match(staff.subject, /Payment Confirmation Received/);
  });

  it("scenario 11: ODOO_SYNC_FAILED subject is distinct from QUOTATION_READY", () => {
    const failed = renderLifecycleEmail({
      type: "ODOO_SYNC_FAILED",
      orderId: "o1",
      payload: basePayload(),
      kind: "INTERNAL",
    });
    const ready = renderLifecycleEmail({
      type: "QUOTATION_READY",
      orderId: "o1",
      payload: basePayload(),
      kind: "INTERNAL",
    });
    assert.match(failed.subject, /Quotation Sync Failed/);
    assert.match(ready.subject, /Quotation Created/);
    assert.notEqual(failed.subject, ready.subject);
  });

  it("escapes markup in dealer/station/note fields", () => {
    const { html } = renderLifecycleEmail({
      type: "ORDER_SUBMITTED",
      orderId: "o1",
      payload: basePayload({
        dealerName: "<script>x</script>",
        stationName: "<b>y</b>",
        note: "<img src=x>",
      }),
      kind: "INTERNAL",
    });
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<b>y</b>"));
    assert.ok(!html.includes("<img src=x>"));
  });

  it("orderUrls split staff and dealer portals", () => {
    assert.deepEqual(orderUrls("abc"), {
      staff: "https://portal.test/intelligence/retail/orders/abc",
      dealer: "https://portal.test/dealer/orders/abc",
    });
  });
});

describe("snapshot helpers (scenario 10 frozen labels)", () => {
  it("litresByProduct sums PMS/AGO only", () => {
    assert.deepEqual(
      litresByProduct([
        { product: "PMS", quantityLitres: 1000 },
        { product: "AGO", quantityLitres: 500 },
        { product: "PMS", quantityLitres: 200 },
      ]),
      { pmsLitres: 1200, agoLitres: 500 }
    );
  });

  it("buildLifecyclePayload freezes status labels and amounts at emit time", () => {
    const payload = buildLifecyclePayload({
      order: {
        id: "o1",
        reference: "DO-LOCK",
        amountDue: "2193.00",
        odooQuotationNumber: "S0001",
        dealerOrganization: { name: "Lock Dealer" },
        station: { name: "Lock Station" },
        lines: [{ product: "PMS", quantityLitres: 1000 }],
        payments: [
          { amount: "1000.00", status: "CONFIRMED" },
          { amount: "500.00", status: "SUBMITTED" },
        ],
        proforma: { amount: "2193.00" },
      },
      from: "AWAITING_PAYMENT",
      to: "PAYMENT_VERIFICATION",
      note: "instalment",
      payment: { amount: "500.00", bankReference: "FT1", method: "MANUAL" },
      occurredAt: new Date("2026-12-09T12:00:00.000Z"),
    });
    assert.equal(payload.toLabel, "Payment verification");
    assert.equal(payload.fromLabel, "Awaiting payment");
    assert.equal(payload.paymentAmount, "500.00");
    assert.equal(payload.bankReference, "FT1");
    assert.equal(payload.occurredAt, "2026-12-09T12:00:00.000Z");
    assert.equal(payload.pmsLitres, 1000);
  });
});

describe("recipient resolution (scenarios 1, 6, 7, 12, 15)", () => {
  it("validates email shape", () => {
    assert.equal(isValidEmail("a@b.co"), true);
    assert.equal(isValidEmail("bad"), false);
    assert.equal(isValidEmail(" "), false);
  });

  it("includes all ACTIVE INTERNAL + order dealer only; dedupes shared email; warns invalid", async () => {
    const orderOrg = "org-a";
    const otherOrg = "org-b";
    const users = [
      { id: "i1", email: "staff1@example.test", accountType: "INTERNAL", status: "ACTIVE", dealerOrganizationId: null },
      { id: "i2", email: "Staff2@example.test", accountType: "INTERNAL", status: "ACTIVE", dealerOrganizationId: null },
      { id: "i3", email: "disabled@example.test", accountType: "INTERNAL", status: "DISABLED", dealerOrganizationId: null },
      { id: "i4", email: "bad@", accountType: "INTERNAL", status: "ACTIVE", dealerOrganizationId: null },
      { id: "d1", email: "dealer@example.test", accountType: "DEALER", status: "ACTIVE", dealerOrganizationId: orderOrg },
      { id: "d2", email: "staff1@example.test", accountType: "DEALER", status: "ACTIVE", dealerOrganizationId: orderOrg }, // shared
      { id: "d3", email: "other@example.test", accountType: "DEALER", status: "ACTIVE", dealerOrganizationId: otherOrg },
      { id: "d4", email: "", accountType: "DEALER", status: "ACTIVE", dealerOrganizationId: orderOrg },
    ];

    const db = {
      dealerOrder: {
        findUnique: async () => ({ dealerOrganizationId: orderOrg }),
      },
      user: {
        findMany: async ({ where }: { where: Record<string, unknown> }) => {
          return users.filter((u) => {
            if (where.accountType && u.accountType !== where.accountType) return false;
            if (where.status && u.status !== where.status) return false;
            if (where.dealerOrganizationId && u.dealerOrganizationId !== where.dealerOrganizationId) return false;
            return true;
          });
        },
      },
    };

    const { recipients, warnings } = await resolveOrderNotifyRecipients(db as never, "order-1");
    const emails = recipients.map((r) => r.email.toLowerCase()).sort();
    assert.deepEqual(emails, ["dealer@example.test", "staff1@example.test", "staff2@example.test"]);
    assert.equal(recipients.length, 3, "scenario 15: unique valid emails only");
    assert.ok(!emails.includes("other@example.test"), "scenario 12: unrelated dealer org excluded");
    assert.ok(warnings.some((w) => w.includes("invalid email")));
    assert.ok(warnings.some((w) => w.includes("no email")));
  });

  it("scenario 6: newly ACTIVE internal appears on the next resolve", async () => {
    const live = [
      { id: "a", email: "a@example.test", accountType: "INTERNAL", status: "ACTIVE" },
    ];
    const db = {
      dealerOrder: { findUnique: async () => ({ dealerOrganizationId: "org" }) },
      user: {
        findMany: async ({ where }: { where: { accountType?: string; status?: string } }) => {
          if (where.accountType === "DEALER") return [];
          return live.filter((u) => u.status === where.status);
        },
      },
    };
    const first = await resolveOrderNotifyRecipients(db as never, "o");
    assert.equal(first.recipients.length, 1);
    live.push({ id: "b", email: "b@example.test", accountType: "INTERNAL", status: "ACTIVE" });
    const second = await resolveOrderNotifyRecipients(db as never, "o");
    assert.equal(second.recipients.length, 2);
  });
});

describe("lifecycle chain subject coverage (scenario 2)", () => {
  const chain: OrderLifecycleEventType[] = [
    "ORDER_SUBMITTED",
    "ODOO_SYNC_PENDING",
    "QUOTATION_READY",
    "PFI_ISSUED",
    "AWAITING_PAYMENT",
    "PAYMENT_CONFIRMATION_SUBMITTED",
    "PAYMENT_VERIFICATION",
    "PAYMENT_CONFIRMED",
    "ORDER_PARTIALLY_FUNDED",
    "ORDER_FULLY_FUNDED",
    "ORDER_BOOKED",
    "WAITING_KRA_INVOICE",
    "KRA_INVOICE_RECEIVED",
    "DEPOT_DOCS_RECEIVED",
    "LOADING",
    "TRUCK_RELEASED",
    "IN_TRANSIT",
    "DELIVERED",
    "CLOSED",
  ];

  it("emits a distinct subject for each milestone in the happy-path chain", () => {
    const subjects = chain.map((type) => subjectForEvent(type, "DO-CHAIN"));
    assert.equal(new Set(subjects).size, subjects.length);
    for (const s of subjects) assert.match(s, /^TRI \|/);
  });
});
