import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stationDisplayName } from "./display";

describe("stationDisplayName", () => {
  it("prefers station name over tradingName (dealer alias)", () => {
    assert.equal(
      stationDisplayName({
        name: "Rimpa",
        tradingName: "RABAN ENERGY TRADING COMPANY LIMITED",
      }),
      "Rimpa"
    );
  });

  it("falls back to tradingName when name is empty", () => {
    assert.equal(stationDisplayName({ name: "  ", tradingName: "Alias" }), "Alias");
  });

  it("returns an em dash when nothing usable is set", () => {
    assert.equal(stationDisplayName(null), "—");
    assert.equal(stationDisplayName({}), "—");
  });
});
