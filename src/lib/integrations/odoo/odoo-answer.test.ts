import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { odooAnswerText } from "./odoo-answer";

describe("odooAnswerText", () => {
  it("passes on a warning Odoo shows instead of acting", () => {
    const answer = {
      type: "ir.actions.client",
      tag: "display_notification",
      params: { title: "Prepayment required", message: "<p>The customer's prepayment does not cover this order.</p>" },
    };
    assert.equal(odooAnswerText(answer), " Odoo said: Prepayment required — The customer's prepayment does not cover this order.");
  });

  it("names the window Odoo opened when it wants a person to fill it in", () => {
    const answer = { type: "ir.actions.act_window", name: "Credit Check", res_model: "credit.control.request" };
    assert.equal(odooAnswerText(answer), " Odoo opened “Credit Check” (credit.control.request) instead, which needs a person in Odoo.");
  });

  it("shows HTML entities as the characters they stand for", () => {
    const answer = { params: { message: "Can&#39;t book: A &amp; B &lt;ok&gt;&nbsp;now" } };
    assert.equal(odooAnswerText(answer), " Odoo said: Can't book: A & B <ok> now");
  });

  it("decodes each entity once, so a written &amp;lt; stays &lt;", () => {
    assert.equal(odooAnswerText({ params: { message: "use &amp;lt; here" } }), " Odoo said: use &lt; here");
  });

  it("says nothing extra when Odoo returns nothing useful", () => {
    for (const answer of [true, false, null, undefined, 1, {}, { type: "ir.actions.act_window_close" }]) {
      assert.equal(odooAnswerText(answer), "", JSON.stringify(answer));
    }
  });
});
