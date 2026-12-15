import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { noteBackoffMs } from "./odoo-notes";

describe("noteBackoffMs", () => {
  it("waits 1m, 5m, 15m, 1h, then 3h for ever (no give-up)", () => {
    const min = 60_000;
    assert.deepEqual([1, 2, 3, 4, 5, 20].map(noteBackoffMs), [min, 5 * min, 15 * min, 60 * min, 180 * min, 180 * min]);
  });
});
