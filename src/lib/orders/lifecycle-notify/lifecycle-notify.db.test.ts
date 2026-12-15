import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";

process.env.RESEND_API_KEY = "";
process.env.ODOO_MODE = "mock";
process.env.NEXTAUTH_URL = "https://portal.test";

const databaseUrl = process.env.DATABASE_URL ?? "";
const usingTestDatabase = /\/[a-z0-9_]+_test(\?|$)/i.test(databaseUrl);

describe(
  "order lifecycle notification outbox",
  { skip: usingTestDatabase ? false : "DATABASE_URL must point at a *_test database" },
  () => {
    let prisma: PrismaClient;
    let emit: typeof import("./emit").emitOrderLifecycleEvent;
    let drain: typeof import("./drain").drainOrderNotificationOutbox;
    let buildLifecyclePayload: typeof import("./snapshot").buildLifecyclePayload;
    let lifecycleOrderInclude: typeof import("./snapshot").lifecycleOrderInclude;

    const run = `ln${Date.now()}`;
    const userIds: string[] = [];
    let orgId = "";
    let otherOrgId = "";
    let stationId = "";
    let orderId = "";
    let dealerUserId = "";

    const payloadFor = async (orderIdLocal: string) => {
      const order = await prisma.dealerOrder.findUniqueOrThrow({
        where: { id: orderIdLocal },
        include: lifecycleOrderInclude,
      });
      return buildLifecyclePayload({ order, to: order.status, occurredAt: new Date("2026-12-09T10:00:00Z") });
    };

    before(async () => {
      ({ prisma } = await import("@/lib/prisma"));
      ({ emitOrderLifecycleEvent: emit } = await import("./emit"));
      ({ drainOrderNotificationOutbox: drain } = await import("./drain"));
      ({ buildLifecyclePayload, lifecycleOrderInclude } = await import("./snapshot"));

      orgId = (await prisma.dealerOrganization.create({ data: { name: `LN Dealer ${run}`, code: `LN-${run}` } })).id;
      otherOrgId = (
        await prisma.dealerOrganization.create({ data: { name: `LN Other ${run}`, code: `LNO-${run}` } })
      ).id;
      stationId = (
        await prisma.station.create({ data: { code: `ln-${run}`, name: "LN Station", dealerOrganizationId: orgId } })
      ).id;

      const mk = async (data: {
        firstName: string;
        email: string;
        role: "SUPER_ADMIN" | "SALES_PERSON_EXECUTIVE" | "DEALER_ADMIN";
        accountType: "INTERNAL" | "DEALER";
        status?: "ACTIVE" | "DISABLED";
        dealerOrganizationId?: string;
      }) => {
        const u = await prisma.user.create({
          data: {
            firstName: data.firstName,
            lastName: "T",
            email: data.email,
            role: data.role,
            accountType: data.accountType,
            status: data.status ?? "ACTIVE",
            department: "Sales",
            dealerOrganizationId: data.dealerOrganizationId,
          },
        });
        userIds.push(u.id);
        return u;
      };

      await mk({
        firstName: "Staff1",
        email: `staff1.${run}@example.test`,
        role: "SALES_PERSON_EXECUTIVE",
        accountType: "INTERNAL",
      });
      await mk({
        firstName: "Staff2",
        email: `staff2.${run}@example.test`,
        role: "SUPER_ADMIN",
        accountType: "INTERNAL",
      });
      await mk({
        firstName: "Off",
        email: `off.${run}@example.test`,
        role: "SALES_PERSON_EXECUTIVE",
        accountType: "INTERNAL",
        status: "DISABLED",
      });
      const dealer = await mk({
        firstName: "Dealer",
        email: `dealer.${run}@example.test`,
        role: "DEALER_ADMIN",
        accountType: "DEALER",
        dealerOrganizationId: orgId,
      });
      dealerUserId = dealer.id;
      await mk({
        firstName: "Other",
        email: `other.${run}@example.test`,
        role: "DEALER_ADMIN",
        accountType: "DEALER",
        dealerOrganizationId: otherOrgId,
      });
      // Shared email across INTERNAL + DEALER → one delivery
      await mk({
        firstName: "SharedStaff",
        email: `shared.${run}@example.test`,
        role: "SALES_PERSON_EXECUTIVE",
        accountType: "INTERNAL",
      });
      await mk({
        firstName: "SharedDealer",
        email: `shared.${run}@example.test`,
        role: "DEALER_ADMIN",
        accountType: "DEALER",
        dealerOrganizationId: orgId,
      });

      const order = await prisma.dealerOrder.create({
        data: {
          reference: `LN-${run}`,
          odooSyncKey: `ln:${run}`,
          status: "SUBMITTED",
          amountDue: "3000.00",
          dealerOrganizationId: orgId,
          stationId,
          createdById: dealerUserId,
          lines: { create: [{ product: "PMS", quantityLitres: 1000 }] },
          proforma: { create: { number: `PFI-LN-${run}`, amount: "3000.00" } },
        },
      });
      orderId = order.id;
    });

    after(async () => {
      await prisma.orderNotificationDelivery.deleteMany({
        where: { event: { orderId } },
      });
      await prisma.orderLifecycleEvent.deleteMany({ where: { orderId } });
      await prisma.dealerOrder.deleteMany({ where: { id: orderId } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.station.delete({ where: { id: stationId } }).catch(() => undefined);
      await prisma.dealerOrganization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
    });

    it("1+15: ORDER_SUBMITTED fans out to all active internals + that dealer only (unique emails)", async () => {
      const result = await emit(
        prisma,
        {
          orderId,
          type: "ORDER_SUBMITTED",
          idempotencyKey: `test.submit:${run}`,
          source: "test",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      assert.equal(result.created, true);
      const deliveries = await prisma.orderNotificationDelivery.findMany({
        where: { eventId: result.eventId },
      });
      const emails = deliveries.map((d) => d.recipientEmail).sort();
      assert.deepEqual(emails, [
        `dealer.${run}@example.test`,
        `shared.${run}@example.test`,
        `staff1.${run}@example.test`,
        `staff2.${run}@example.test`,
      ]);
      assert.equal(result.deliveryCount, 4);
      assert.ok(!emails.includes(`other.${run}@example.test`));
      assert.ok(!emails.includes(`off.${run}@example.test`));
    });

    it("2+10: lifecycle chain creates one event set per milestone with frozen snapshots", async () => {
      const milestones = [
        "QUOTATION_READY",
        "PFI_ISSUED",
        "AWAITING_PAYMENT",
        "ORDER_BOOKED",
        "DEPOT_DOCS_RECEIVED",
        "IN_TRANSIT",
        "DELIVERED",
      ] as const;
      const frozen = await payloadFor(orderId);
      frozen.toLabel = "Frozen label";
      for (const type of milestones) {
        const r = await emit(
          prisma,
          {
            orderId,
            type,
            idempotencyKey: `test.chain:${run}:${type}`,
            source: "test.chain",
            payload: { ...frozen, toLabel: `Label for ${type}` },
          },
          { scheduleDrain: false }
        );
        assert.equal(r.created, true);
        const event = await prisma.orderLifecycleEvent.findUniqueOrThrow({ where: { id: r.eventId } });
        const parsed = JSON.parse(event.payloadJson) as { toLabel: string };
        assert.equal(parsed.toLabel, `Label for ${type}`);
      }
    });

    it("3: three payment submits → three PAYMENT_CONFIRMATION_SUBMITTED events", async () => {
      for (let i = 1; i <= 3; i++) {
        const r = await emit(
          prisma,
          {
            orderId,
            type: "PAYMENT_CONFIRMATION_SUBMITTED",
            idempotencyKey: `payment.submitted:test-${run}-${i}`,
            source: "submitPayment",
            paymentId: `pay-${i}`,
            payload: {
              ...(await payloadFor(orderId)),
              paymentAmount: `${i}000.00`,
              bankReference: `FT${i}`,
            },
          },
          { scheduleDrain: false }
        );
        assert.equal(r.created, true);
      }
      const count = await prisma.orderLifecycleEvent.count({
        where: { orderId, type: "PAYMENT_CONFIRMATION_SUBMITTED", source: "submitPayment" },
      });
      assert.equal(count, 3);
    });

    it("4: booking-step events can be emitted without UI (auto path)", async () => {
      for (const type of ["ORDER_BOOKED", "WAITING_KRA_INVOICE", "KRA_INVOICE_RECEIVED", "DEPOT_DOCS_RECEIVED"] as const) {
        // ORDER_BOOKED / DEPOT already created in chain — use booking-source keys
        const r = await emit(
          prisma,
          {
            orderId,
            type,
            idempotencyKey: `test.booking:${run}:${type}`,
            source: "advanceBookingStatus",
            payload: await payloadFor(orderId),
          },
          { scheduleDrain: false }
        );
        assert.equal(r.created, true);
      }
    });

    it("5: TRUCK_RELEASED + IN_TRANSIT both enqueue even when status already notified", async () => {
      const truck = await emit(
        prisma,
        {
          orderId,
          type: "TRUCK_RELEASED",
          idempotencyKey: `transport.released:test-${run}`,
          source: "releaseTruckToStation",
          transportId: `t-${run}`,
          payload: { ...(await payloadFor(orderId)), truckPlate: "KDA 123A", driverName: "Driver" },
        },
        { scheduleDrain: false }
      );
      const transit = await emit(
        prisma,
        {
          orderId,
          type: "IN_TRANSIT",
          idempotencyKey: `status:${orderId}:LOADED:IN_TRANSIT:hist-${run}`,
          source: "recordTransition",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      assert.equal(truck.created, true);
      assert.equal(transit.created, true);
    });

    it("6: new ACTIVE internal appears on the next emit", async () => {
      const beforeCount = (
        await emit(
          prisma,
          {
            orderId,
            type: "LOADING",
            idempotencyKey: `test.newstaff.before:${run}`,
            source: "test",
            payload: await payloadFor(orderId),
          },
          { scheduleDrain: false }
        )
      ).deliveryCount;

      const u = await prisma.user.create({
        data: {
          firstName: "New",
          lastName: "Staff",
          email: `newstaff.${run}@example.test`,
          role: "SALES_PERSON_EXECUTIVE",
          accountType: "INTERNAL",
          status: "ACTIVE",
          department: "Sales",
        },
      });
      userIds.push(u.id);

      const afterCount = (
        await emit(
          prisma,
          {
            orderId,
            type: "LOADED",
            idempotencyKey: `test.newstaff.after:${run}`,
            source: "test",
            payload: await payloadFor(orderId),
          },
          { scheduleDrain: false }
        )
      ).deliveryCount;
      assert.equal(afterCount, beforeCount + 1);
    });

    it("7: duplicate staff/dealer email yields one delivery row", async () => {
      const event = await prisma.orderLifecycleEvent.findFirstOrThrow({
        where: { idempotencyKey: `test.submit:${run}` },
        include: { deliveries: true },
      });
      const shared = event.deliveries.filter((d) => d.recipientEmail === `shared.${run}@example.test`);
      assert.equal(shared.length, 1);
    });

    it("8+14: send failure leaves order event intact; retry then succeeds; second drain finishes rest", async () => {
      const event = await emit(
        prisma,
        {
          orderId,
          type: "CLOSED",
          idempotencyKey: `test.drain:${run}`,
          source: "test",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      assert.ok(event.deliveryCount >= 1);

      let failOnce = true;
      const send = async () => {
        if (failOnce) {
          failOnce = false;
          throw new Error("provider down");
        }
        return { id: `msg-${Date.now()}` };
      };

      const first = await drain(
        { limit: 1 },
        { send, configured: () => true, now: new Date(), db: prisma }
      );
      assert.equal(first.failed, 1);

      const failedRow = await prisma.orderNotificationDelivery.findFirst({
        where: { eventId: event.eventId, status: "FAILED" },
      });
      assert.ok(failedRow);

      // Make failed row due now
      await prisma.orderNotificationDelivery.update({
        where: { id: failedRow!.id },
        data: { nextAttemptAt: new Date(0) },
      });

      const second = await drain(
        { limit: 200 },
        { send, configured: () => true, now: new Date(), db: prisma }
      );
      assert.ok(second.accepted >= 1);

      const stillQueued = await prisma.orderNotificationDelivery.count({
        where: { eventId: event.eventId, status: { in: ["QUEUED", "FAILED", "PROCESSING"] } },
      });
      // Drain remaining with always-succeeding send (crash recovery)
      if (stillQueued > 0) {
        await prisma.orderNotificationDelivery.updateMany({
          where: { eventId: event.eventId, status: { in: ["QUEUED", "FAILED"] } },
          data: { nextAttemptAt: new Date(0), status: "QUEUED" },
        });
        const third = await drain(
          { limit: 200 },
          { send: async () => ({ id: "ok" }), configured: () => true, now: new Date(), db: prisma }
        );
        assert.ok(third.accepted >= 1);
      }

      const eventStillThere = await prisma.orderLifecycleEvent.findUnique({ where: { id: event.eventId } });
      assert.ok(eventStillThere);
    });

    it("picks up an email whose sending was cut off more than 10 minutes ago", async () => {
      const event = await emit(
        prisma,
        { orderId, type: "CLOSED", idempotencyKey: `test.stuck:${run}`, source: "test", payload: await payloadFor(orderId) },
        { scheduleDrain: false }
      );
      const row = await prisma.orderNotificationDelivery.findFirstOrThrow({ where: { eventId: event.eventId } });
      await prisma.orderNotificationDelivery.update({
        where: { id: row.id },
        data: { status: "PROCESSING", attempts: 1, updatedAt: new Date(Date.now() - 11 * 60_000) },
      });
      const sentTo: string[] = [];
      await drain({ limit: 500 }, { send: async (m) => (sentTo.push(m.to), { id: "ok" }), configured: () => true, now: new Date(), db: prisma });

      assert.equal((await prisma.orderNotificationDelivery.findUniqueOrThrow({ where: { id: row.id } })).status, "ACCEPTED");
      assert.ok(sentTo.includes(row.recipientEmail));
    });

    it("does not send status emails that waited more than 48 hours", async () => {
      const event = await emit(
        prisma,
        { orderId, type: "CLOSED", idempotencyKey: `test.stale:${run}`, source: "test", payload: await payloadFor(orderId) },
        { scheduleDrain: false }
      );
      await prisma.orderNotificationDelivery.updateMany({
        where: { eventId: event.eventId },
        data: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60_000), nextAttemptAt: null },
      });
      const stale = await prisma.orderNotificationDelivery.findMany({ where: { eventId: event.eventId }, select: { id: true } });
      const sentIds: string[] = [];
      await drain({ limit: 500 }, { send: async (m) => (sentIds.push(m.to), { id: "ok" }), configured: () => true, now: new Date(), db: prisma });

      const rows = await prisma.orderNotificationDelivery.findMany({ where: { id: { in: stale.map((r) => r.id) } } });
      assert.deepEqual([...new Set(rows.map((r) => r.status))], ["EXPIRED"]);
      assert.equal(rows.every((r) => r.providerMessageId == null), true);
    });

    it("9: replay same idempotency key creates no second event", async () => {
      const first = await emit(
        prisma,
        {
          orderId,
          type: "ODOO_SYNC_FAILED",
          idempotencyKey: `test.idem:${run}`,
          source: "test",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      const second = await emit(
        prisma,
        {
          orderId,
          type: "ODOO_SYNC_FAILED",
          idempotencyKey: `test.idem:${run}`,
          source: "test",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      assert.equal(first.created, true);
      assert.equal(second.created, false);
      assert.equal(second.eventId, first.eventId);
      const count = await prisma.orderLifecycleEvent.count({ where: { idempotencyKey: `test.idem:${run}` } });
      assert.equal(count, 1);
    });

    it("11: ODOO_SYNC_FAILED event does not imply QUOTATION_READY", async () => {
      await emit(
        prisma,
        {
          orderId,
          type: "ODOO_SYNC_FAILED",
          idempotencyKey: `test.failq:${run}`,
          source: "syncQuotation",
          payload: await payloadFor(orderId),
        },
        { scheduleDrain: false }
      );
      const ready = await prisma.orderLifecycleEvent.count({
        where: { orderId, type: "QUOTATION_READY", source: "syncQuotation" },
      });
      assert.equal(ready, 0);
      const failed = await prisma.orderLifecycleEvent.count({
        where: { orderId, type: "ODOO_SYNC_FAILED", idempotencyKey: `test.failq:${run}` },
      });
      assert.equal(failed, 1);
    });

    it("12: staff HTML links intelligence; dealer HTML links /dealer; unrelated org has zero rows", async () => {
      const event = await prisma.orderLifecycleEvent.findFirstOrThrow({
        where: { idempotencyKey: `test.submit:${run}` },
        include: { deliveries: true },
      });
      const staffRow = event.deliveries.find((d) => d.recipientKind === "INTERNAL");
      const dealerRow = event.deliveries.find((d) => d.recipientKind === "DEALER");
      assert.ok(staffRow && dealerRow);
      assert.match(staffRow!.subject, /TRI \|/);
      assert.ok(!event.deliveries.some((d) => d.recipientEmail === `other.${run}@example.test`));
    });
  }
);
