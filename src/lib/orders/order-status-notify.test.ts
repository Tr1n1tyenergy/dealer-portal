import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { orderStatusEmail } from "./order-status-notify";

const base = {
  orderReference: "DO-2026-000031",
  dealerName: "ABC Supplies Limited",
  fromLabel: "Payment confirmed",
  toLabel: "Order booked",
  note: "Order booked and approved in Odoo",
  orderUrl: "https://portal.test/intelligence/retail/orders/o1",
  forDealer: false,
};

describe("order status update email (legacy template)", () => {
  it("names the order and new status in the subject", () => {
    assert.equal(orderStatusEmail(base).subject, "Order update: DO-2026-000031 is now Order booked");
  });

  it("lists previous and new status, note, and staff order link", () => {
    const { html } = orderStatusEmail(base);
    assert.match(html, /Payment confirmed/);
    assert.match(html, /Order booked/);
    assert.match(html, /Order booked and approved in Odoo/);
    assert.match(html, /href="https:\/\/portal\.test\/intelligence\/retail\/orders\/o1"/);
    assert.match(html, /Open order/);
  });

  it("uses the dealer order URL and wording for dealers", () => {
    const { html } = orderStatusEmail({
      ...base,
      forDealer: true,
      orderUrl: "https://portal.test/dealer/orders/o1",
    });
    assert.match(html, /your order/i);
    assert.match(html, /href="https:\/\/portal\.test\/dealer\/orders\/o1"/);
    assert.match(html, /View order/);
  });

  it("never lets names or notes inject markup", () => {
    const { html } = orderStatusEmail({
      ...base,
      dealerName: "<script>x</script> Ltd",
      note: "<b>note</b>",
    });
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<b>note</b>"));
  });
});
