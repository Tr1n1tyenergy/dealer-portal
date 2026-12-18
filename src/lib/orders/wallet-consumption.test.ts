import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { walletConsumptionDue } from "./wallet-consumption";

describe("walletConsumptionDue", () => {
  it("consumes the invoiced part of a larger receipt once", () => {
    assert.equal(walletConsumptionDue(1.4, 1.5, 0), 1.4);
    assert.equal(walletConsumptionDue(1.4, 1.5, 1.4), 0);
  });

  it("does not consume credit that never entered the wallet", () => {
    assert.equal(walletConsumptionDue(2133200, 0, 0), 0);
  });

  it("caps consumption at the deposited amount", () => {
    assert.equal(walletConsumptionDue(100, 40, 0), 40);
  });
});
