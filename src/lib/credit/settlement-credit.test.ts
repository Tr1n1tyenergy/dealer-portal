import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeOrderSettlement } from "@/lib/orders/financial-settlement";

describe("Phase 2A settlement credit rules", () => {
  it("caps additional credit required at outstanding", () => {
    const s = computeOrderSettlement({
      pfiAmount: "100.00",
      payments: [{ amount: "70.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" }],
      allocatedCreditCents: 0,
      additionalCreditCents: 50_00,
    });
    assert.equal(s.additionalCreditRequiredCents, 30_00);
    assert.equal(s.projectedOutstandingCents, 0);
  });

  it("excludes PENDING allocations by only counting committed A passed in", () => {
    const s = computeOrderSettlement({
      pfiAmount: "100.00",
      payments: [{ amount: "50.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" }],
      allocatedCreditCents: 0,
      additionalCreditCents: 50_00,
    });
    assert.equal(s.financiallyEligibleForBooking, false);
    assert.equal(s.actualSettledCents, 50_00);
  });

  it("does not double-count surplus into additional credit", () => {
    const s = computeOrderSettlement({
      pfiAmount: "100.00",
      payments: [{ amount: "150.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" }],
      allocatedCreditCents: 0,
      additionalCreditCents: 0,
    });
    assert.equal(s.orderSurplusCents, 50_00);
    assert.equal(s.financiallyEligibleForBooking, true);
  });
});
