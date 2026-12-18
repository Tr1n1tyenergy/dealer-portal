import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBookingBlocker } from "./booking-blocker";

describe("parseBookingBlocker", () => {
  it("classifies HOD quotation approval messages with quotation + status", () => {
    const blocker = parseBookingBlocker(
      'Quotation S01545 is “draft” and still needs HOD approval before booking. The order is funded; approve the quotation in Odoo (or via TRI once manual approval ships), then book.'
    );
    assert.equal(blocker?.kind, "hod");
    if (blocker?.kind !== "hod") return;
    assert.equal(blocker.quotation, "S01545");
    assert.equal(blocker.status, "draft");
    assert.match(blocker.title, /approval required/i);
    assert.match(blocker.detail, /Approve it in Odoo/i);
  });

  it("accepts straight quotes as well as curly quotes", () => {
    const blocker = parseBookingBlocker(
      'Quotation SO123 is "pending" and still needs HOD approval before booking.'
    );
    assert.equal(blocker?.kind, "hod");
    if (blocker?.kind !== "hod") return;
    assert.equal(blocker.quotation, "SO123");
    assert.equal(blocker.status, "pending");
  });

  it("returns a generic blocker for other fulfillment errors", () => {
    const blocker = parseBookingBlocker("Odoo is down");
    assert.equal(blocker?.kind, "generic");
    assert.equal(blocker?.detail, "Odoo is down");
  });

  it("returns null for empty messages", () => {
    assert.equal(parseBookingBlocker(null), null);
    assert.equal(parseBookingBlocker(""), null);
    assert.equal(parseBookingBlocker("   "), null);
  });
});
