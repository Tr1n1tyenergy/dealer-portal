import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyticsCsv, exportPeriod } from "./export";
import type { InsightHistory, InsightOrder } from "./live";

// Thursday 3 Dec 2026, 13:00 in Nairobi (UTC+3).
const now = new Date("2026-12-03T10:00:00Z");
const HOUR = 3_600_000;
const iso = (p: { start: Date; end: Date }) => ({ start: p.start.toISOString(), end: p.end.toISOString() });

describe("exportPeriod", () => {
  it("covers the Monday-to-Sunday week of the chosen date, Nairobi midnight to midnight", () => {
    assert.deepEqual(iso(exportPeriod("week", new Date("2026-11-26T00:00:00Z"), now)), {
      start: "2026-11-22T21:00:00.000Z",
      end: "2026-11-29T21:00:00.000Z",
    });
  });

  it("covers a whole past month and year, across the year boundary", () => {
    assert.deepEqual(iso(exportPeriod("month", new Date("2026-11-15T00:00:00Z"), now)), {
      start: "2026-10-31T21:00:00.000Z",
      end: "2026-11-30T21:00:00.000Z",
    });
    assert.deepEqual(iso(exportPeriod("year", new Date("2025-06-01T00:00:00Z"), now)), {
      start: "2024-12-31T21:00:00.000Z",
      end: "2025-12-31T21:00:00.000Z",
    });
  });

  it("stops the current period at now, and defaults to today's date", () => {
    const thisMonth = exportPeriod("month", null, now);
    assert.equal(thisMonth.start.toISOString(), "2026-11-30T21:00:00.000Z");
    assert.equal(thisMonth.end.toISOString(), now.toISOString());
    assert.equal(exportPeriod("day", null, now).start.toISOString(), "2026-12-02T21:00:00.000Z");
  });

  it("labels the period the way stock reporting does", () => {
    assert.equal(exportPeriod("month", new Date("2026-11-15T00:00:00Z"), now).label, "November 2026");
  });
});

describe("analyticsCsv", () => {
  const order = (id: string, hoursAgo: number, status: InsightOrder["status"] = "DELIVERED", dealerName = "Pery, Growers"): InsightOrder => ({
    id,
    reference: `DO-${id}`,
    status,
    createdAt: new Date(now.getTime() - hoursAgo * HOUR),
    updatedAt: now,
    dealerName,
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
  const today = exportPeriod("day", null, now);

  it("lists each order with the hours each step took, plus totals and medians for the period", () => {
    const history = [
      h("1", "SUBMITTED", 10), h("1", "PFI_ISSUED", 9), h("1", "PAYMENT_CONFIRMED", 6), h("1", "ORDER_BOOKED", 5.5),
      h("2", "SUBMITTED", 8), h("2", "PFI_ISSUED", 5),
    ];
    const csv = analyticsCsv([order("1", 10), order("2", 8, "AWAITING_PAYMENT")], history, today.start, today.end, "Day · 03 Dec 2026");
    const lines = csv.replace(/^﻿/, "").trim().split("\r\n");

    assert.equal(lines[0], "Range,Day · 03 Dec 2026,03 Dec 2026 – 03 Dec 2026");
    assert.ok(lines.includes("Orders,2"));
    assert.ok(lines.includes("Litres,10000"));
    assert.ok(lines.includes('"Order → PFI issued (median hours, orders placed in this period)",2.0'));
    assert.ok(lines.includes('"Paid → booked in Odoo (median hours, orders placed in this period)",0.5'));
    const header = lines.findIndex((l) => l.startsWith("Order,Dealer"));
    assert.ok(header > 0);
    assert.equal(lines[header + 1], 'DO-1,"Pery, Growers",Kitale,Delivered,5000,0,1000000.00,2026-12-03 03:00,1.0,3.0,0.5,,');
    assert.equal(lines[header + 2], 'DO-2,"Pery, Growers",Kitale,Awaiting payment,5000,0,1000000.00,2026-12-03 05:00,3.0,,,,');
  });

  it("opens cleanly in Excel: UTF-8 marker first and Windows line ends", () => {
    const csv = analyticsCsv([order("1", 2)], [], today.start, today.end, "Today");
    assert.ok(csv.startsWith("﻿"));
    assert.ok(csv.includes("\r\n"));
    assert.ok(!/[^\r]\n/.test(csv));
  });

  it("stops a name from running as a spreadsheet formula", () => {
    const csv = analyticsCsv([order("1", 2, "DELIVERED", '=HYPERLINK("x")')], [], today.start, today.end, "Today");
    assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  });

  it("leaves out cancelled and draft orders and orders placed before the period", () => {
    const csv = analyticsCsv(
      [order("1", 10, "CANCELLED"), order("2", 10, "DRAFT"), order("3", 30)],
      [],
      today.start,
      today.end,
      "Today"
    );
    assert.ok(csv.includes("Orders,0"));
    assert.ok(!csv.includes("DO-3"));
  });
});
