import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { creditMoneyLabel } from "@/lib/credit/display";

describe("dealer credit display integrity", () => {
  it("does not show KES 0.00 for unavailable credit", () => {
    assert.equal(creditMoneyLabel(0, "UNAVAILABLE").text, "—");
    assert.equal(creditMoneyLabel(0, "UNMAPPED").text, "—");
  });

  it("shows verified zero as KES 0.00", () => {
    assert.match(creditMoneyLabel(0, "VERIFIED").text, /0\.00/);
  });
});
