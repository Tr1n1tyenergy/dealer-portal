import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import type { OdooClient, PaidOrderFulfillment } from "@/lib/integrations/odoo/types";

// Integration tests: these need a real PostgreSQL database whose name ends in `_test`
// (see .env.test.local and `npm run test:db`). They never run against tri_dev or Neon.
const databaseUrl = process.env.DATABASE_URL ?? "";
const usingTestDatabase = /\/[a-z0-9_]+_test(\?|$)/i.test(databaseUrl);

const pdf = Buffer.from("%PDF-1.4 test");
const ALL_DOCUMENTS: PaidOrderFulfillment["documents"] = (["etims-invoice", "sale-order", "loading-order", "gate-pass"] as const).map(
  (kind) => ({ kind, fileName: `${kind}.pdf`, bytes: pdf })
);

function fulfilled(): PaidOrderFulfillment {
  return {
    approvalStatus: "approved",
    saleState: "sale",
    invoiceId: 7,
    invoiceNumber: "INV/2026/0007",
    pickingId: 9,
    etimsInvoiceNumber: "KRA-7",
    etimsReceiptNumber: "R-7",
    documents: ALL_DOCUMENTS,
    documentError: null,
  };
}

/** A live Odoo stand-in: only bookFuelOrder is used (no validate / eTIMS). */
function fakeOdoo(bookFuelOrder: () => Promise<PaidOrderFulfillment>) {
  let calls = 0;
  const client = {
    mode: "live",
    bookFuelOrder: async () => {
      calls += 1;
      const result = await bookFuelOrder();
      return {
        approvalStatus: result.approvalStatus,
        saleState: result.saleState,
        pickingId: result.pickingId,
        documents: result.documents.filter((d) => d.kind !== "etims-invoice"),
        documentError: result.documentError,
      };
    },
    fulfillPaidOrder: async () => {
      calls += 1;
      return bookFuelOrder();
    },
  } as unknown as OdooClient;
  return { client, calls: () => calls };
}

describe(
  "booking a paid order in Odoo",
  { skip: usingTestDatabase ? false : "DATABASE_URL must point at a *_test database" },
  () => {
    let prisma: PrismaClient;
    let service: typeof import("./service");
    const run = `b${Date.now()}`;
    let actorId = "";
    let organizationId = "";
    let eldoretStationId = "";
    let nairobiStationId = "";
    let eldoretDepotId = "";
    let createdEldoretDepot = false;
    let sequence = 0;

    async function paidOrder(stationId: string) {
      sequence += 1;
      return prisma.dealerOrder.create({
        data: {
          reference: `TEST-${run}-${sequence}`,
          odooSyncKey: `test:${run}:${sequence}`,
          odooQuotationId: String(1000 + sequence),
          status: "PAYMENT_CONFIRMED",
          dealerOrganizationId: organizationId,
          stationId,
          createdById: actorId,
        },
      });
    }

    async function station(code: string, name: string) {
      const existing = await prisma.station.findUnique({ where: { code } });
      return existing
        ? (await prisma.station.update({ where: { id: existing.id }, data: { dealerOrganizationId: organizationId } })).id
        : (await prisma.station.create({ data: { code, name, dealerOrganizationId: organizationId } })).id;
    }

    before(async () => {
      ({ prisma } = await import("@/lib/prisma"));
      service = await import("./service");
      organizationId = (await prisma.dealerOrganization.create({ data: { name: `Test Dealer ${run}`, code: `TEST-${run}` } })).id;
      // kitale loads at KPC Eldoret (KPCED); dagoretti at Lake Oil (LakeO), which gets no depot here.
      eldoretStationId = await station("kitale", "Kitale");
      nairobiStationId = await station("dagoretti", "Dagoretti");
      await prisma.depot.deleteMany({ where: { code: "LakeO", orders: { none: {} }, users: { none: {} } } });
      const eldoret = await prisma.depot.findUnique({ where: { code: "KPCED" } });
      createdEldoretDepot = !eldoret;
      eldoretDepotId = (eldoret ?? (await prisma.depot.create({ data: { code: "KPCED", name: "KPC Eldoret Terminal" } }))).id;
      actorId = (
        await prisma.user.create({
          data: {
            firstName: "Test",
            lastName: "Executive",
            email: `booking.${run}@example.test`,
            department: "Sales",
            role: "SALES_PERSON_EXECUTIVE",
            status: "ACTIVE",
          },
        })
      ).id;
    });

    after(async () => {
      const orders = await prisma.dealerOrder.findMany({ where: { dealerOrganizationId: organizationId }, select: { id: true } });
      for (const order of orders) await prisma.storedFile.deleteMany({ where: { key: { startsWith: `order-doc/${order.id}/` } } });
      await prisma.dealerOrder.deleteMany({ where: { dealerOrganizationId: organizationId } });
      await prisma.activityLog.deleteMany({ where: { actorId } });
      await prisma.user.delete({ where: { id: actorId } });
      if (createdEldoretDepot) await prisma.depot.delete({ where: { id: eldoretDepotId } });
      await prisma.dealerOrganization.delete({ where: { id: organizationId } });
      await prisma.$disconnect();
    });

    it("hands a booked order to the depot of its station's loading terminal", async () => {
      const order = await paidOrder(eldoretStationId);
      const odoo = fakeOdoo(async () => fulfilled());

      await service.continuePaidOrder(order.id, actorId, odoo.client);

      const saved = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
      assert.equal(saved.status, "DEPOT_DOCS_RECEIVED");
      assert.equal(saved.depotId, eldoretDepotId);
      assert.equal(saved.fulfillmentError, null);
      assert.equal(saved.bookingStartedAt, null);
    });

    it("advances to depot docs with sale order + loading order only (gate pass comes after delivery)", async () => {
      const order = await paidOrder(eldoretStationId);
      const odoo = fakeOdoo(async () => ({
        ...fulfilled(),
        documents: fulfilled().documents.filter((d) => d.kind === "sale-order" || d.kind === "loading-order"),
      }));

      await service.continuePaidOrder(order.id, actorId, odoo.client);

      const saved = await prisma.dealerOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: { documents: { select: { kind: true } } },
      });
      assert.equal(saved.status, "DEPOT_DOCS_RECEIVED");
      assert.equal(saved.fulfillmentError, null);
      const kinds = new Set(saved.documents.map((d) => d.kind));
      assert.equal(kinds.has("sale-order"), true);
      assert.equal(kinds.has("loading-order"), true);
      assert.equal(kinds.has("gate-pass"), false);
    });

    it("stays booked with a depot error when no depot is set up for the terminal", async () => {
      const order = await paidOrder(nairobiStationId);

      await service.continuePaidOrder(order.id, actorId, fakeOdoo(async () => fulfilled()).client);

      const saved = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
      assert.equal(saved.status, "ORDER_BOOKED");
      assert.equal(saved.depotId, null);
      assert.match(saved.fulfillmentError ?? "", /LakeO/);
    });

    it("books once when Book order is pressed twice at the same moment", async () => {
      const order = await paidOrder(eldoretStationId);
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const odoo = fakeOdoo(async () => {
        await gate;
        return fulfilled();
      });

      const first = service.continuePaidOrder(order.id, actorId, odoo.client);
      const second = service.continuePaidOrder(order.id, actorId, odoo.client);
      await new Promise((resolve) => setTimeout(resolve, 200));
      release();
      await Promise.all([first, second]);

      assert.equal(odoo.calls(), 1);
      assert.equal((await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "DEPOT_DOCS_RECEIVED");
    });

    it("books once when Book order is pressed while the background booking runs", async () => {
      const order = await paidOrder(eldoretStationId);
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const odoo = fakeOdoo(async () => {
        await gate;
        return fulfilled();
      });

      // The background run (Confirm & Receipt) and the staff Book order button, at the same time.
      const background = service.continuePaidOrder(order.id, actorId, odoo.client);
      await new Promise((resolve) => setTimeout(resolve, 100));
      const bookOrder = service.continuePaidOrder(order.id, actorId, odoo.client);
      await new Promise((resolve) => setTimeout(resolve, 200));
      release();
      await Promise.all([background, bookOrder]);

      assert.equal(odoo.calls(), 1);
    });

    it("treats a booking started 60 seconds ago as still running", async () => {
      const order = await paidOrder(eldoretStationId);
      const odoo = fakeOdoo(async () => fulfilled());

      await prisma.dealerOrder.update({ where: { id: order.id }, data: { bookingStartedAt: new Date(Date.now() - 60_000) } });
      await service.continuePaidOrder(order.id, actorId, odoo.client);
      assert.equal(odoo.calls(), 0);

      await prisma.dealerOrder.update({ where: { id: order.id }, data: { bookingStartedAt: new Date(Date.now() - 7 * 60_000) } });
      await service.continuePaidOrder(order.id, actorId, odoo.client);
      assert.equal(odoo.calls(), 1);
      assert.equal((await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "DEPOT_DOCS_RECEIVED");
    });

    it("a slow run does not clear a newer run's lock", async () => {
      const order = await paidOrder(eldoretStationId);
      const newer = new Date(Date.now() + 60_000);
      const odoo = fakeOdoo(async () => {
        // While this run waited on Odoo, its lock went stale and another run took over.
        await prisma.dealerOrder.update({ where: { id: order.id }, data: { bookingStartedAt: newer } });
        return fulfilled();
      });

      await service.continuePaidOrder(order.id, actorId, odoo.client);

      const saved = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
      assert.equal(saved.bookingStartedAt?.getTime(), newer.getTime());
    });

    it("notes the booking in Odoo in the name of the person who booked", async () => {
      const order = await paidOrder(eldoretStationId);
      await service.continuePaidOrder(order.id, actorId, fakeOdoo(async () => fulfilled()).client);

      const note = await prisma.odooNote.findUniqueOrThrow({ where: { dedupeKey: `booked:${order.id}` } });
      assert.equal(note.model, "sale.order");
      assert.equal(note.resId, Number(order.odooQuotationId));
      assert.equal(note.authorUserId, actorId);
      assert.match(note.body, /^Order booked in Odoo from the dealer portal by Test Executive/);
    });

    it("names the person who confirmed the payment when a page view finished the booking", async () => {
      const order = await paidOrder(eldoretStationId);
      const confirmer = await prisma.user.create({
        data: { firstName: "Faith", lastName: "Finance", email: `confirmer.${run}@example.test`, department: "Finance", role: "SALES_PERSON_EXECUTIVE", status: "ACTIVE" },
      });
      try {
        await prisma.paymentRecord.create({
          data: { orderId: order.id, amount: "100.00", status: "CONFIRMED", method: "MANUAL", bankReference: `FTBOOK${run}`, reviewedById: confirmer.id, reviewedAt: new Date() },
        });

        await service.continuePaidOrder(order.id, actorId, fakeOdoo(async () => fulfilled()).client, null);

        const note = await prisma.odooNote.findUniqueOrThrow({ where: { dedupeKey: `booked:${order.id}` } });
        assert.equal(note.authorUserId, confirmer.id);
      } finally {
        await prisma.paymentRecord.deleteMany({ where: { orderId: order.id } });
        await prisma.user.delete({ where: { id: confirmer.id } });
      }
    });

    it("still books when the lookup for the booking note fails", async () => {
      const order = await paidOrder(eldoretStationId);
      const delegate = prisma.paymentRecord as unknown as { findFirst: (...a: unknown[]) => Promise<unknown> };
      const original = delegate.findFirst;
      delegate.findFirst = () => Promise.reject(new Error("connection lost"));
      try {
        await service.continuePaidOrder(order.id, actorId, fakeOdoo(async () => fulfilled()).client, null);
      } finally {
        delegate.findFirst = original;
      }
      assert.equal((await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "DEPOT_DOCS_RECEIVED");
    });

    it("lets Book order try again after Odoo fails", async () => {
      const order = await paidOrder(eldoretStationId);

      await service.continuePaidOrder(order.id, actorId, fakeOdoo(async () => Promise.reject(new Error("Odoo is down"))).client);
      const failed = await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } });
      assert.equal(failed.status, "PAYMENT_CONFIRMED");
      assert.equal(failed.fulfillmentError, "Odoo is down");
      assert.equal(failed.bookingStartedAt, null);

      const retry = fakeOdoo(async () => fulfilled());
      await service.continuePaidOrder(order.id, actorId, retry.client);
      assert.equal(retry.calls(), 1);
      assert.equal((await prisma.dealerOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "DEPOT_DOCS_RECEIVED");
    });
  }
);
