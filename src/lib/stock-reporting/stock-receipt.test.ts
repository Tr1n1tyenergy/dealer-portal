import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { receiptLevelLitres, receiptWindowStart, validateReceiptAllocation } from "./stock-receipt";

const tanks = [
  {
    tankKey: "PMS-1",
    product: "PMS" as const,
    capacityLitres: 50_000,
    bookLitres: 20_000,
    alreadyInBook: false,
    previousLitres: 0,
    otherReportReceiptLitres: 0,
  },
  {
    tankKey: "AGO-1",
    product: "AGO" as const,
    capacityLitres: 40_000,
    bookLitres: 10_000,
    alreadyInBook: false,
    previousLitres: 0,
    otherReportReceiptLitres: 0,
  },
  {
    tankKey: "AGO-2",
    product: "AGO" as const,
    capacityLitres: 40_000,
    bookLitres: 10_000,
    alreadyInBook: false,
    previousLitres: 0,
    otherReportReceiptLitres: 0,
  },
];

describe("receiptLevelLitres", () => {
  it("adds a new receipt on top of the opening", () => {
    assert.equal(
      receiptLevelLitres({
        bookLitres: 20_000,
        alreadyInBook: false,
        previousLitres: 0,
        nextLitres: 30_000,
        otherReportReceiptLitres: 0,
      }),
      50_000
    );
  });

  it("replaces litres already folded into the book", () => {
    assert.equal(
      receiptLevelLitres({
        bookLitres: 50_000,
        alreadyInBook: true,
        previousLitres: 30_000,
        nextLitres: 25_000,
        otherReportReceiptLitres: 0,
      }),
      45_000
    );
  });
});

describe("validateReceiptAllocation", () => {
  it("accepts a full split across the tanks that received it", () => {
    const result = validateReceiptAllocation({
      orderedPms: 30_000,
      orderedAgo: 20_000,
      tanks,
      nextByTank: new Map([
        ["PMS-1", 30_000],
        ["AGO-1", 10_000],
        ["AGO-2", 10_000],
      ]),
    });
    assert.equal(result.ok, true);
  });

  it("accepts less than the order when the truck is short", () => {
    const result = validateReceiptAllocation({
      orderedPms: 30_000,
      orderedAgo: 20_000,
      tanks,
      nextByTank: new Map([
        ["PMS-1", 28_000],
        ["AGO-1", 10_000],
        ["AGO-2", 8_000],
      ]),
    });
    assert.equal(result.ok, true);
  });

  it("rejects more than the ordered product", () => {
    const result = validateReceiptAllocation({
      orderedPms: 30_000,
      orderedAgo: 20_000,
      tanks,
      nextByTank: new Map([["PMS-1", 30_001]]),
    });
    assert.equal(result.ok, false);
  });

  it("rejects a tank that would go over capacity", () => {
    const result = validateReceiptAllocation({
      orderedPms: 40_000,
      orderedAgo: 0,
      tanks,
      nextByTank: new Map([["PMS-1", 30_001]]),
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.fieldErrors["PMS-1"] ?? "", /capacity/i);
  });
});

describe("receiptWindowStart", () => {
  it("starts at Nairobi midnight after the last closed report's day", () => {
    // Report for 25 Nov closed: its dips hold everything delivered up to the end of 25 Nov (Nairobi).
    const start = receiptWindowStart(new Date("2026-11-25T00:00:00Z"), new Date("2026-10-01T08:00:00Z"));
    assert.equal(start.toISOString(), "2026-11-25T21:00:00.000Z");
  });

  it("with no closed report, starts when the station's tanks were set up", () => {
    const tanksSetUp = new Date("2026-11-10T08:30:00Z");
    assert.equal(receiptWindowStart(null, tanksSetUp).toISOString(), tanksSetUp.toISOString());
  });

  it("with no closed report and no tanks, starts now, so nothing old is offered", () => {
    const now = new Date("2026-11-30T09:00:00Z");
    assert.equal(receiptWindowStart(null, null, now).toISOString(), now.toISOString());
  });
});
