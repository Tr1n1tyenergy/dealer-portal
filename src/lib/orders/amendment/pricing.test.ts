import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { amendedPfiTotals, linesChanged } from "./pricing";
import { OrderInputError } from "@/lib/orders/order-input";

describe("amendment pricing (frozen)", () => {
  const current = [
    { product: "PMS" as const, quantityLitres: 6000, unitPriceExVat: "200.000000" },
    { product: "AGO" as const, quantityLitres: 4000, unitPriceExVat: "190.000000" },
  ];

  it("recalculates totals from frozen unit prices", () => {
    const totals = amendedPfiTotals({
      currentLines: current,
      revised: [
        { product: "PMS", quantityLitres: 7000 },
        { product: "AGO", quantityLitres: 4000 },
      ],
    });
    assert.equal(totals.lines.length, 2);
    assert.ok(Number(totals.total) > Number(amendedPfiTotals({ currentLines: current, revised: current }).total));
  });

  it("rejects a product without a frozen price", () => {
    assert.throws(
      () =>
        amendedPfiTotals({
          currentLines: [{ product: "PMS", quantityLitres: 1000, unitPriceExVat: "200.000000" }],
          revised: [
            { product: "PMS", quantityLitres: 1000 },
            { product: "AGO", quantityLitres: 500 },
          ],
        }),
      OrderInputError
    );
  });

  it("rejects zero total quantity", () => {
    assert.throws(
      () =>
        amendedPfiTotals({
          currentLines: current,
          revised: [
            { product: "PMS", quantityLitres: 0 },
            { product: "AGO", quantityLitres: 0 },
          ],
        }),
      OrderInputError
    );
  });

  it("detects line changes", () => {
    assert.equal(linesChanged(current, current), false);
    assert.equal(linesChanged(current, [{ product: "PMS", quantityLitres: 7000 }, { product: "AGO", quantityLitres: 4000 }]), true);
  });
});
