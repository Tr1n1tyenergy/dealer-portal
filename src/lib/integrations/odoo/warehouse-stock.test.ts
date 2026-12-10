import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { availableReservedShares } from "./warehouse-stock";

describe("availableReservedShares", () => {
  it("splits available vs reserved of total physical stock", () => {
    const shares = availableReservedShares(608185, 426290, 181895);
    assert.ok(Math.abs(shares.availablePct - 70.092) < 0.01);
    assert.ok(Math.abs(shares.reservedPct - 29.908) < 0.01);
    assert.equal(Number(shares.availablePct.toFixed(1)), 70.1);
    assert.equal(Number(shares.reservedPct.toFixed(1)), 29.9);
  });

  it("handles zero total without NaN", () => {
    const shares = availableReservedShares(0, 0, 0);
    assert.equal(shares.availablePct, 0);
    assert.equal(shares.reservedPct, 0);
    assert.equal(shares.availableShare, 0);
    assert.equal(shares.reservedShare, 0);
  });

  it("clamps negative display shares for bar widths", () => {
    const shares = availableReservedShares(100, -10, 50);
    assert.equal(shares.availableShare, 0);
    assert.equal(shares.reservedShare, 0.5);
  });
});
