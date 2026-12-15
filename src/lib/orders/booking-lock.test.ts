import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookingRunning } from "./booking-lock";

describe("bookingRunning", () => {
  const now = new Date("2026-12-15T09:00:00Z");
  it("is false when no booking has started", () => assert.equal(bookingRunning(null, now), false));
  it("is true for a booking started 4 minutes ago", () =>
    assert.equal(bookingRunning(new Date(now.getTime() - 4 * 60_000), now), true));
  it("is false once a booking is older than 6 minutes", () =>
    assert.equal(bookingRunning(new Date(now.getTime() - 7 * 60_000), now), false));
});

describe("booking time budget", () => {
  it("gives every page that starts a booking 300 s and keeps the lock longer than that", async () => {
    const { readFile } = await import("node:fs/promises");
    const { BOOKING_LOCK_MS } = await import("./booking-lock");
    // Book order + page-load resume (order page) and Confirm & Receipt's background booking (payment page).
    for (const page of ["src/app/intelligence/retail/(home)/orders/[id]/page.tsx", "src/app/intelligence/retail/(home)/orders/[id]/payment/page.tsx"]) {
      const seconds = Number((await readFile(page, "utf8")).match(/export const maxDuration = (\d+)/)?.[1]);
      assert.equal(seconds, 300, page);
      assert.ok(BOOKING_LOCK_MS > seconds * 1000 + 30_000, `lock must outlast ${page} with a margin`);
    }
  });
});
