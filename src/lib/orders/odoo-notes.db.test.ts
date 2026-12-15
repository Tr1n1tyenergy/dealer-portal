import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import type { OdooClient, OdooNoteInput } from "@/lib/integrations/odoo/types";

// Integration tests: need a PostgreSQL database whose name ends in `_test` (see .env.test.local).
const databaseUrl = process.env.DATABASE_URL ?? "";
const usingTestDatabase = /\/[a-z0-9_]+_test(\?|$)/i.test(databaseUrl);

function fakeOdoo(post: (input: OdooNoteInput) => Promise<{ messageId: number; authorMatched: boolean }>) {
  const calls: OdooNoteInput[] = [];
  const client = {
    mode: "live",
    postNote: async (input: OdooNoteInput) => {
      calls.push(input);
      return post(input);
    },
  } as unknown as OdooClient;
  return { client, calls };
}

describe("Odoo notes queue", { skip: usingTestDatabase ? false : "DATABASE_URL must point at a *_test database" }, () => {
  let prisma: PrismaClient;
  let notes: typeof import("./odoo-notes");
  const run = `n${Date.now()}`;
  let staffId = "";
  let dealerId = "";
  let organizationId = "";

  before(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    notes = await import("./odoo-notes");
    organizationId = (await prisma.dealerOrganization.create({ data: { name: `Notes Dealer ${run}`, code: `NOTES-${run}` } })).id;
    staffId = (
      await prisma.user.create({
        data: { firstName: "Oscar", lastName: "Otieno", email: `oscar.${run}@example.test`, department: "Sales", role: "SALES_PERSON_EXECUTIVE", status: "ACTIVE" },
      })
    ).id;
    dealerId = (
      await prisma.user.create({
        data: { firstName: "Dee", lastName: "Dealer", email: `dee.${run}@example.test`, department: "Dealer", role: "DEALER_ADMIN", accountType: "DEALER", status: "ACTIVE", dealerOrganizationId: organizationId },
      })
    ).id;
  });

  beforeEach(async () => {
    // The table belongs to this feature; start each test from an empty queue.
    await prisma.odooNote.deleteMany({});
  });

  after(async () => {
    await prisma.odooNote.deleteMany({});
    await prisma.dealerOrder.deleteMany({ where: { dealerOrganizationId: organizationId } });
    await prisma.station.deleteMany({ where: { dealerOrganizationId: organizationId } });
    await prisma.activityLog.deleteMany({ where: { actorId: { in: [staffId, dealerId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [staffId, dealerId] } } });
    await prisma.dealerOrganization.delete({ where: { id: organizationId } });
    await prisma.$disconnect();
  });

  const queue = (over: Partial<Parameters<typeof notes.queueOdooNote>[0]> = {}) =>
    notes.queueOdooNote(
      { orderId: null, model: "sale.order", resId: 44, actorId: staffId, text: (name) => `Order booked in the dealer portal by ${name}.`, dedupeKey: `t:${Math.random()}`, ...over },
      { schedule: false }
    );

  it("queues a note in the staff member's name", async () => {
    await queue({ dedupeKey: "booked:1" });
    const row = await prisma.odooNote.findUniqueOrThrow({ where: { dedupeKey: "booked:1" } });
    assert.equal(row.status, "QUEUED");
    assert.equal(row.authorName, "Oscar Otieno");
    assert.equal(row.authorEmail, `oscar.${run}@example.test`);
    assert.equal(row.body, "Order booked in the dealer portal by Oscar Otieno.");
  });

  it("queues nothing for a dealer, an unknown actor or a missing Odoo record", async () => {
    await queue({ actorId: dealerId });
    await queue({ actorId: null });
    await queue({ resId: null });
    assert.equal(await prisma.odooNote.count(), 0);
  });

  it("queues one note when the same action is queued twice", async () => {
    await queue({ dedupeKey: "booked:2" });
    await queue({ dedupeKey: "booked:2" });
    assert.equal(await prisma.odooNote.count(), 1);
  });

  it("posts due notes and marks them posted", async () => {
    await queue({ dedupeKey: "booked:3" });
    const odoo = fakeOdoo(async () => ({ messageId: 9001, authorMatched: true }));
    const result = await notes.drainOdooNotes({}, { odoo: odoo.client });
    assert.equal(result.posted, 1);
    assert.deepEqual(odoo.calls[0], { model: "sale.order", resId: 44, authorEmail: `oscar.${run}@example.test`, body: "Order booked in the dealer portal by Oscar Otieno." });
    const row = await prisma.odooNote.findUniqueOrThrow({ where: { dedupeKey: "booked:3" } });
    assert.equal(row.status, "POSTED");
    assert.equal(row.odooMessageId, 9001);
    assert.equal(row.authorMatched, true);
    assert.ok(row.postedAt);
  });

  it("keeps retrying when Odoo is down, never gives up, and logs once at the third failure", async () => {
    await queue({ dedupeKey: "booked:4" });
    const odoo = fakeOdoo(async () => Promise.reject(new Error("Odoo is down")));
    let now = Date.now();
    for (let i = 0; i < 10; i += 1) {
      await notes.drainOdooNotes({}, { odoo: odoo.client, now: new Date(now) });
      const row = await prisma.odooNote.findUniqueOrThrow({ where: { dedupeKey: "booked:4" } });
      assert.equal(row.status, "QUEUED");
      assert.equal(row.attempts, i + 1);
      assert.equal(row.lastError, "Odoo is down");
      assert.ok(row.nextAttemptAt.getTime() > now);
      now = row.nextAttemptAt.getTime() + 1;
    }
    assert.equal(odoo.calls.length, 10);
    assert.equal(await prisma.activityLog.count({ where: { action: "ODOO_NOTE_WAITING", actorId: staffId } }), 1);
  });

  it("leaves notes on the sales order and the Odoo payment when staff confirm a payment", async () => {
    const service = await import("./service");
    const stationId = (await prisma.station.create({ data: { code: `notes-${run}`, name: "Notes Station", dealerOrganizationId: organizationId } })).id;
    const order = await prisma.dealerOrder.create({
      data: {
        reference: `NOTE-${run}`,
        odooSyncKey: `note:${run}`,
        odooQuotationId: "321",
        status: "PAYMENT_VERIFICATION",
        amountDue: "1000.00",
        dealerOrganizationId: organizationId,
        stationId,
        createdById: dealerId,
        proforma: { create: { number: `PFI-NOTE-${run}`, amount: "1000.00" } },
      },
    });
    const payment = await prisma.paymentRecord.create({
      data: { orderId: order.id, amount: "1000.00", status: "SUBMITTED", method: "MANUAL", bankReference: `FTNOTE${run}`, odooPaymentId: 555 },
    });

    assert.equal(await service.reviewPayment(payment.id, staffId, true), "done");

    const rows = await prisma.odooNote.findMany({ where: { orderId: order.id }, orderBy: { model: "asc" } });
    assert.deepEqual(rows.map((r) => [r.model, r.resId, r.authorName]), [["account.payment", 555, "Oscar Otieno"], ["sale.order", 321, "Oscar Otieno"]]);
    assert.match(rows[1].body, new RegExp(`^Payment confirmed in the dealer portal by Oscar Otieno: KES 1,000(\\.00)?, .*ref FTNOTE${run} \\(NOTE-${run}\\)\\.$`));
  });

  it("posts a note once when a drain that started minutes ago meets a fresh drain", async () => {
    await queue({ dedupeKey: "booked:6" });
    // Overdue since before either drain started (it waited out an Odoo outage).
    await prisma.odooNote.update({ where: { dedupeKey: "booked:6" }, data: { nextAttemptAt: new Date(Date.now() - 10 * 60_000) } });
    const odoo = fakeOdoo(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return { messageId: 9006, authorMatched: true };
    });
    // The first drain began 5 minutes ago (it spent that long on earlier notes while Odoo was slow).
    const slow = notes.drainOdooNotes({}, { odoo: odoo.client, now: new Date(Date.now() - 5 * 60_000) });
    await new Promise((resolve) => setTimeout(resolve, 30));
    const fresh = notes.drainOdooNotes({}, { odoo: odoo.client });
    await Promise.all([slow, fresh]);
    assert.equal(odoo.calls.length, 1);
  });

  it("still confirms the payment when the lookup for its Odoo note fails", async () => {
    const service = await import("./service");
    const stationId = (await prisma.station.create({ data: { code: `notes2-${run}`, name: "Notes Station 2", dealerOrganizationId: organizationId } })).id;
    const order = await prisma.dealerOrder.create({
      data: {
        reference: `NOTE2-${run}`, odooSyncKey: `note2:${run}`, odooQuotationId: "322", status: "PAYMENT_VERIFICATION", amountDue: "1000.00",
        dealerOrganizationId: organizationId, stationId, createdById: dealerId,
        proforma: { create: { number: `PFI-NOTE2-${run}`, amount: "1000.00" } },
      },
    });
    const payment = await prisma.paymentRecord.create({
      data: { orderId: order.id, amount: "1000.00", status: "SUBMITTED", method: "MANUAL", bankReference: `FTNOTE2${run}` },
    });
    const delegate = prisma.paymentRecord as unknown as { findUniqueOrThrow: (...a: unknown[]) => Promise<unknown> };
    const original = delegate.findUniqueOrThrow;
    // Fail only the note's lookup (it selects the order), as a dropped database connection would.
    delegate.findUniqueOrThrow = (args: unknown) =>
      (args as { select?: { order?: unknown } })?.select?.order ? Promise.reject(new Error("connection lost")) : original.call(prisma.paymentRecord, args);
    try {
      assert.equal(await service.reviewPayment(payment.id, staffId, true), "done");
    } finally {
      delegate.findUniqueOrThrow = original;
    }
    const saved = await prisma.paymentRecord.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(saved.status, "CONFIRMED");
    assert.equal(saved.reviewedById, staffId);
  });

  it("posts a note once when two drains run at the same time", async () => {
    await queue({ dedupeKey: "booked:5" });
    const odoo = fakeOdoo(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return { messageId: 9005, authorMatched: true };
    });
    await Promise.all([notes.drainOdooNotes({}, { odoo: odoo.client }), notes.drainOdooNotes({}, { odoo: odoo.client })]);
    assert.equal(odoo.calls.length, 1);
  });
});
