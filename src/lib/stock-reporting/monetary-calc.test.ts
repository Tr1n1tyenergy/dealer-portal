import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeMonetarySummary,
  expectedAmountKes,
  parseKesInput,
} from "./monetary-calc";
import { closeBalanceMessage, resolveSellingPrices } from "./monetary";

describe("expectedAmountKes", () => {
  it("matches mockup PMS and AGO expected amounts", () => {
    assert.equal(expectedAmountKes(10000, 200), 2_000_000);
    assert.equal(expectedAmountKes(10000, 190), 1_900_000);
  });
});

describe("computeMonetarySummary", () => {
  it("matches mockup balanced collections", () => {
    const s = computeMonetarySummary({
      meterPms: 10000,
      meterAgo: 10000,
      pricePms: 200,
      priceAgo: 190,
      cashKes: 1_200_000,
      mpesaKes: 1_700_000,
      cardKes: 1_000_000,
    });
    assert.equal(s.expectedTotalKes, 3_900_000);
    assert.equal(s.collectionsTotalKes, 3_900_000);
    assert.equal(s.differenceKes, 0);
    assert.equal(s.state, "BALANCED");
  });

  it("preserves signed shortage and overage", () => {
    const shortage = computeMonetarySummary({
      meterPms: 10000,
      meterAgo: 10000,
      pricePms: 200,
      priceAgo: 190,
      cashKes: 1_150_000,
      mpesaKes: 1_700_000,
      cardKes: 1_000_000,
    });
    assert.equal(shortage.differenceKes, -50_000);
    assert.equal(shortage.state, "SHORTAGE");

    const overage = computeMonetarySummary({
      meterPms: 10000,
      meterAgo: 10000,
      pricePms: 200,
      priceAgo: 190,
      cashKes: 1_250_000,
      mpesaKes: 1_700_000,
      cardKes: 1_000_000,
    });
    assert.equal(overage.differenceKes, 50_000);
    assert.equal(overage.state, "OVERAGE");
  });

  it("treats blank collections as incomplete, not zero", () => {
    const s = computeMonetarySummary({
      meterPms: 10000,
      meterAgo: 10000,
      pricePms: 200,
      priceAgo: 190,
      cashKes: null,
      mpesaKes: null,
      cardKes: null,
    });
    assert.equal(s.state, "INCOMPLETE");
    assert.equal(s.collectionsTotalKes, null);
    assert.equal(s.differenceKes, null);
  });
});

describe("parseKesInput", () => {
  it("rejects negatives and invalid text", () => {
    assert.equal(parseKesInput("-1"), null);
    assert.equal(parseKesInput("abc"), null);
    assert.equal(parseKesInput("1,200,000.00"), 1_200_000);
  });
});

describe("resolveSellingPrices", () => {
  it("explains the prices to dealers in plain words, whatever their source", () => {
    const note = (p: Parameters<typeof resolveSellingPrices>[0]) => resolveSellingPrices(p).note;
    assert.equal(note({ stationCode: "kitale" }), "Selling prices are the EPRA maximum pump prices for the town your fuel is loaded from.");
    assert.equal(note({ stationCode: "kitale", snapshotPms: 200, snapshotAgo: 190 }), "Selling prices saved with this report.");
    for (const stationCode of [null, "no-such-station"]) {
      assert.equal(note({ stationCode }), "We don't have selling prices for this station yet. Contact Trinity Support.");
    }
  });
});

describe("closeBalanceMessage", () => {
  it("tells the dealer how far off they are and what to do", () => {
    assert.equal(
      closeBalanceMessage(-1250.5),
      "Collections are KES 1,250.50 short. They must match expected sales exactly before you can close the report."
    );
    assert.equal(
      closeBalanceMessage(300),
      "Collections are KES 300.00 over. They must match expected sales exactly before you can close the report."
    );
  });
});
