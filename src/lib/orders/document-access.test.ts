import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOpenOrderDocument } from "./document-access";

const order = { dealerOrganizationId: "org-a", depotId: "depot-1" };

describe("who may open an order's PDFs", () => {
  it("lets the order's dealer open the invoice and sale order, but not the depot papers", () => {
    const dealer = { accountType: "DEALER", dealerOrganizationId: "org-a" };
    assert.equal(canOpenOrderDocument(dealer, order, "etims-invoice"), true);
    assert.equal(canOpenOrderDocument(dealer, order, "sale-order"), true);
    assert.equal(canOpenOrderDocument(dealer, order, "loading-order"), false);
  });

  it("refuses another dealer", () => {
    assert.equal(canOpenOrderDocument({ accountType: "DEALER", dealerOrganizationId: "org-b" }, order, "etims-invoice"), false);
    assert.equal(canOpenOrderDocument({ accountType: "DEALER", dealerOrganizationId: null }, order, "etims-invoice"), false);
  });

  it("lets the order's depot open the loading papers, but not the invoice, and refuses other depots", () => {
    const depot = { accountType: "DEPOT", role: "DEPOT_MANAGER", depotId: "depot-1" };
    assert.equal(canOpenOrderDocument(depot, order, "loading-order"), true);
    assert.equal(canOpenOrderDocument(depot, order, "gate-pass"), true);
    assert.equal(canOpenOrderDocument(depot, order, "etims-invoice"), false);
    assert.equal(canOpenOrderDocument({ ...depot, depotId: "depot-2" }, order, "loading-order"), false);
    assert.equal(canOpenOrderDocument({ ...depot, depotId: null }, { ...order, depotId: null }, "loading-order"), false);
  });

  it("lets staff with Orders view open everything, and refuses staff without it", () => {
    const staff = { accountType: "INTERNAL", role: "SALES_PERSON_EXECUTIVE", permissions: "[]" };
    assert.equal(canOpenOrderDocument(staff, order, "loading-order"), true);
    assert.equal(canOpenOrderDocument({ ...staff, permissions: '{"orders.view":"deny"}' }, order, "etims-invoice"), false);
  });
});
