import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL ?? "";
const usingTestDatabase = /\/[a-z0-9_]+_test(\?|$)/i.test(databaseUrl);

describe("KPC delivery worker", { skip: usingTestDatabase ? false : "DATABASE_URL must point at a *_test database" }, () => {
  let prisma: PrismaClient;
  let kpc: typeof import("./kpc-delivery");
  const run = `k${Date.now()}`;
  let organizationId = "";
  let userId = "";
  let stationId = "";

  before(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    kpc = await import("./kpc-delivery");
    organizationId = (await prisma.dealerOrganization.create({ data: { name: `KPC Dealer ${run}`, code: `KPC-${run}` } })).id;
    stationId = (await prisma.station.create({ data: { code: `kpc-${run}`, name: "KPC Station", dealerOrganizationId: organizationId } })).id;
    userId = (
      await prisma.user.create({
        data: { firstName: "Depot", lastName: "Manager", email: `depot.${run}@example.test`, department: "Depot", role: "SALES_PERSON_EXECUTIVE", status: "ACTIVE" },
      })
    ).id;
  });

  after(async () => {
    await prisma.dealerOrder.deleteMany({ where: { dealerOrganizationId: organizationId } });
    await prisma.station.deleteMany({ where: { id: stationId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.dealerOrganization.delete({ where: { id: organizationId } });
    await prisma.$disconnect();
  });

  it("leaves a run that has been quiet for 60 seconds alone (one Odoo call can take 180 s)", async () => {
    const order = await prisma.dealerOrder.create({
      data: { reference: `KPC-${run}`, odooSyncKey: `kpc:${run}`, status: "DEPOT_DOCS_RECEIVED", dealerOrganizationId: organizationId, stationId, createdById: userId },
    });
    const process = await prisma.orderDeliveryProcess.create({
      data: { orderId: order.id, idempotencyKey: `kpc-test:${run}`, status: "RUNNING", stage: "UPDATE_ODOO", submissionJson: "{}" },
    });
    await prisma.orderDeliveryProcess.update({ where: { id: process.id }, data: { updatedAt: new Date(Date.now() - 60_000) } });

    await kpc.runDeliveryProcess(process.id);

    const after = await prisma.orderDeliveryProcess.findUniqueOrThrow({ where: { id: process.id } });
    assert.equal(after.status, "RUNNING");
    assert.equal(after.stage, "UPDATE_ODOO");
  });
});
