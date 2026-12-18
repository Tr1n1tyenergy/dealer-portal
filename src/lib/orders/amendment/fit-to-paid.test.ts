import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fitQuantitiesToReceiptedFunds, revisedExceedsReceipted } from "./fit-to-paid";

const lines = [
  { product: "PMS" as const, quantityLitres: 1000, unitPriceExVat: "100.000000" },
  { product: "AGO" as const, quantityLitres: 1000, unitPriceExVat: "100.000000" },
];

describe("fitQuantitiesToReceiptedFunds", () => {
  it("scales litres so revised total does not exceed receipted funds", () => {
    // Full order: 2000 L × 100 + 8% VAT = 216000.00
    const fit = fitQuantitiesToReceiptedFunds({
      currentLines: lines,
      targetTotalCents: 108_000_00, // half
    });
    assert.ok(fit);
    assert.ok(fit!.totalCents <= 108_000_00);
    assert.ok(fit!.pms + fit!.ago > 0);
    assert.ok(fit!.pms <= 1000 && fit!.ago <= 1000);
  });

  it("keeps quantities when already under target", () => {
    const fit = fitQuantitiesToReceiptedFunds({
      currentLines: lines,
      targetTotalCents: 500_000_00,
    });
    assert.equal(fit?.pms, 1000);
    assert.equal(fit?.ago, 1000);
    assert.ok((fit?.surplusCents ?? 0) > 0);
  });
});

describe("revisedExceedsReceipted", () => {
  it("flags when revised PFI is above receipted", () => {
    assert.equal(revisedExceedsReceipted("2.00", 150), true);
    assert.equal(revisedExceedsReceipted("1.50", 150), false);
    assert.equal(revisedExceedsReceipted("1.50", 0), false);
  });
});
