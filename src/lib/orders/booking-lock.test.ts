import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookingRunning } from "./booking-lock";

describe("bookingRunning", () => {
  const now = new Date("2026-12-15T09:00:00Z");
  it("is false when no booking has started", () => assert.equal(bookingRunning(null, now), false));
  it("is true for a booking started 4 minutes ago", () =>
    assert.equal(bookingRunning(new Date(now.getTime() - 4 * 60_000), now), true));
  it("is false once a booking is older than 5 minutes", () =>
    assert.equal(bookingRunning(new Date(now.getTime() - 6 * 60_000), now), false));
});
