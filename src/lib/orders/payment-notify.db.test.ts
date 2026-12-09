import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";

// Integration tests: need a real PostgreSQL database whose name ends in `_test`.
const databaseUrl = process.env.DATABASE_URL ?? "";
const usingTestDatabase = /\/[a-z0-9_]+_test(\?|$)/i.test(databaseUrl);

process.env.RESEND_API_KEY = "";

describe(
  "payment submit enqueues lifecycle outbox for all internal + dealer (replaces SPE-only notify)",
  { skip: usingTestDatabase ? false : "DATABASE_URL must point at a *_test database" },
  () => {
    let prisma: PrismaClient;
    let emit: typeof import("./lifecycle-notify").emitOrderLifecycleEvent;
    let notify: typeof import("./payment-notify");
    const run = `pn${Date.now()}`;
    const userIds: string[] = [];
    let orgId = "";
    let stationId = "";
    let orderId = "";
    let paymentId = "";

    const user = async (
      role: "SALES_PERSON_EXECUTIVE" | "SUPER_ADMIN" | "DEALER_ADMIN",
      status: "ACTIVE" | "DISABLED",
      who: string,
      extra: Record<string, unknown> = {}
    ) => {
      const u = await prisma.user.create({
        data: {
          firstName: who,
          lastName: "T",
          email: `${who}.${run}@example.test`,
          role,
          status,
          department: "Sales",
          ...extra,
        },
      });
      userIds.push(u.id);
      return u;
    };

    before(async () => {
      ({ prisma } = await import("@/lib/prisma"));
      ({ emitOrderLifecycleEvent: emit } = await import("./lifecycle-notify"));
      notify = await import("./payment-notify");
      orgId = (await prisma.dealerOrganization.create({ data: { name: `Notify Dealer ${run}`, code: `PN-${run}` } })).id;
      stationId = (await prisma.station.create({ data: { code: `pn-${run}`, name: "Notify Station", dealerOrganizationId: orgId } })).id;
      await user("SALES_PERSON_EXECUTIVE", "ACTIVE", "spe1", { accountType: "INTERNAL" });
      await user("SALES_PERSON_EXECUTIVE", "ACTIVE", "spe2", { accountType: "INTERNAL" });
      await user("SALES_PERSON_EXECUTIVE", "DISABLED", "speoff", { accountType: "INTERNAL" });
      await user("SUPER_ADMIN", "ACTIVE", "admin", { accountType: "INTERNAL" });
      const dealer = await user("DEALER_ADMIN", "ACTIVE", "dealer", {
        accountType: "DEALER",
        dealerOrganizationId: orgId,
      });
      const order = await prisma.dealerOrder.create({
        data: {
          reference: `PN-${run}`,
          odooSyncKey: `pn:${run}`,
          status: "PAYMENT_VERIFICATION",
          amountDue: "2193200.00",
          dealerOrganizationId: orgId,
          stationId,
          createdById: dealer.id,
        },
      });
      orderId = order.id;
      paymentId = (
        await prisma.paymentRecord.create({
          data: {
            orderId: order.id,
            amount: "2193200.00",
            status: "SUBMITTED",
            method: "MANUAL",
            bankAccountNumber: "1080281394514",
            bankReference: "FT26328DYBZ4",
            submittedById: dealer.id,
          },
        })
      ).id;
    });

    after(async () => {
      await prisma.orderNotificationDelivery.deleteMany({ where: { event: { orderId } } });
      await prisma.orderLifecycleEvent.deleteMany({ where: { orderId } });
      await prisma.dealerOrder.deleteMany({ where: { dealerOrganizationId: orgId } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.station.delete({ where: { id: stationId } });
      await prisma.dealerOrganization.delete({ where: { id: orgId } });
    });

    it("legacy notifySalesOfPayment is a no-op (outbox owns delivery)", async () => {
      await assert.doesNotReject(() => notify.notifySalesOfPayment(paymentId));
      await assert.doesNotReject(() =>
        notify.notifySalesOfPayment(paymentId, {
          send: async () => {
            throw new Error("should not run");
          },
          configured: () => true,
        })
      );
    });

    it("PAYMENT_CONFIRMATION_SUBMITTED creates deliveries for every active internal + dealer", async () => {
      const result = await emit(
        prisma,
        {
          orderId,
          type: "PAYMENT_CONFIRMATION_SUBMITTED",
          idempotencyKey: `payment.submitted:${paymentId}`,
          source: "submitPayment",
          paymentId,
          payload: {
            orderReference: `PN-${run}`,
            dealerName: `Notify Dealer ${run}`,
            stationName: "Notify Station",
            paymentAmount: "2193200.00",
            bankReference: "FT26328DYBZ4",
            paymentMethod: "MANUAL",
            occurredAt: new Date().toISOString(),
          },
        },
        { scheduleDrain: false }
      );
      assert.equal(result.created, true);
      const deliveries = await prisma.orderNotificationDelivery.findMany({ where: { eventId: result.eventId } });
      const locals = deliveries
        .map((d) => d.recipientEmail)
        .filter((e) => e.endsWith(`${run}@example.test`))
        .map((e) => e.split(".")[0])
        .sort();
      assert.deepEqual(locals, ["admin", "dealer", "spe1", "spe2"]);
      assert.match(deliveries[0]!.subject, /Payment Confirmation Received/);
    });
  }
);
