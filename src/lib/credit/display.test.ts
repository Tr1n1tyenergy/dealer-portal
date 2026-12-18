import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { creditMoneyLabel, odooCustomerDisplay } from "./display";

describe("creditMoneyLabel", () => {
  it("shows em dash for unknown balances", () => {
    assert.deepEqual(creditMoneyLabel(0, "UNMAPPED"), { text: "—", known: false });
    assert.deepEqual(creditMoneyLabel(0, "UNAVAILABLE"), { text: "—", known: false });
  });

  it("shows KES 0.00 only when verified or stale", () => {
    assert.equal(creditMoneyLabel(0, "VERIFIED").known, true);
    assert.match(creditMoneyLabel(0, "VERIFIED").text, /0\.00/);
    assert.equal(creditMoneyLabel(150, "STALE").known, true);
  });
});

describe("odooCustomerDisplay", () => {
  it("shortens raw export external ids", () => {
    const d = odooCustomerDisplay("__export__.res_partner_2484_14cdb6a0", 2484);
    assert.equal(d.short, "#2484");
    assert.match(d.full ?? "", /__export__/);
  });
});
