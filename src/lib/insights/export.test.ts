import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyticsCsv, exportWindowStart } from "./export";
import type { InsightHistory, InsightOrder } from "./live";

// Thursday 3 Dec 2026, 13:00 in Nairobi (UTC+3).
const now = new Date("2026-12-03T10:00:00Z");
const HOUR = 3_600_000;

describe("exportWindowStart", () => {
  it("starts each range at Nairobi midnight: today, Monday, the 1st, 1 January", () => {
    assert.equal(exportWindowStart("day", now).toISOString(), "2026-12-02T21:00:00.000Z");
    assert.equal(exportWindowStart("week", now).toISOString(), "2026-11-29T21:00:00.000Z");
    assert.equal(exportWindowStart("month", now).toISOString(), "2026-11-30T21:00:00.000Z");
    assert.equal(exportWindowStart("year", now).toISOString(), "2025-12-31T21:00:00.000Z");
  });

  it("a week that starts on a Sunday still goes back to Monday", () => {
    const sunday = new Date("2026-12-06T08:00:00Z");
    assert.equal(exportWindowStart("week", sunday).toISOString(), "2026-11-29T21:00:00.000Z");
  });
});

describe("analyticsCsv", () => {
  const order = (id: string, hoursAgo: number, status: InsightOrder["status"] = "DELIVERED"): InsightOrder => ({
    id,
    reference: `DO-${id}`,
    status,
    createdAt: new Date(now.getTime() - hoursAgo * HOUR),
    updatedAt: now,
    dealerName: "Pery, Growers",
    stationName: "Kitale",
    stationCode: "kitale",
    amountDue: "1000000.00",
    lines: [{ product: "PMS", quantityLitres: 5000 }],
  });
  const h = (orderId: string, toStatus: string, hoursAgo: number): InsightHistory => ({
    orderId,
    toStatus,
    createdAt: new Date(now.getTime() - hoursAgo * HOUR),
  });

  it("lists each order with the hours each step took, plus totals and medians for the range", () => {
    const history = [
      h("1", "SUBMITTED", 10), h("1", "PFI_ISSUED", 9), h("1", "PAYMENT_CONFIRMED", 6), h("1", "ORDER_BOOKED", 5.5),
      h("2", "SUBMITTED", 8), h("2", "PFI_ISSUED", 5),
    ];
    const csv = analyticsCsv([order("1", 10), order("2", 8, "AWAITING_PAYMENT")], history, exportWindowStart("day", now), now, "Today");
    const lines = csv.trim().split("\n");

    assert.match(lines[0], /^Range,Today,03 Dec 2026 – 03 Dec 2026$/);
    assert.ok(lines.includes("Orders,2"));
    assert.ok(lines.includes("Litres,10000"));
    assert.ok(lines.includes("Order → PFI issued (median hours),2.0"));
    assert.ok(lines.includes("Paid → booked in Odoo (median hours),0.5"));
    const header = lines.indexOf(lines.find((l) => l.startsWith("Order,Dealer"))!);
    assert.ok(header > 0);
    assert.equal(lines[header + 1], 'DO-1,"Pery, Growers",Kitale,DELIVERED,5000,0,1000000.00,2026-12-03 03:00,1.0,3.0,0.5,,');
    assert.equal(lines[header + 2], 'DO-2,"Pery, Growers",Kitale,AWAITING_PAYMENT,5000,0,1000000.00,2026-12-03 05:00,3.0,,,,');
  });

  it("leaves out cancelled and draft orders and orders placed before the range", () => {
    const csv = analyticsCsv(
      [order("1", 10, "CANCELLED"), order("2", 10, "DRAFT"), order("3", 30)],
      [],
      exportWindowStart("day", now),
      now,
      "Today"
    );
    assert.ok(csv.includes("Orders,0"));
    assert.ok(!csv.includes("DO-3"));
  });
});
