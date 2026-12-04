import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { notifyOrderStatusChange, orderStatusEmail } from "./order-status-notify";

const base = {
  orderReference: "DO-2026-000031",
  dealerName: "ABC Supplies Limited",
  fromLabel: "Payment confirmed",
  toLabel: "Order booked",
  note: "Order booked and approved in Odoo",
  orderUrl: "https://portal.test/intelligence/retail/orders/o1",
  forDealer: false,
};

describe("order status update email", () => {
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

describe("notifyOrderStatusChange recipients", () => {
  it("emails every internal staff address and every dealer address once", async () => {
    const sent: { to: string; subject: string }[] = [];
    await notifyOrderStatusChange(
      {
        orderId: "o1",
        orderReference: "DO-2026-000031",
        dealerName: "ABC Supplies Limited",
        dealerOrganizationId: "org1",
        from: "PAYMENT_CONFIRMED",
        to: "ORDER_BOOKED",
        note: "Booked",
      },
      {
        configured: () => true,
        staffEmails: async () => ["staff@trinity.test", "spe@trinity.test", "staff@trinity.test"],
        dealerEmails: async () => ["dealer@abc.test", "spe@trinity.test"],
        send: async (message) => {
          sent.push({ to: message.to, subject: message.subject });
        },
      }
    );
    assert.deepEqual(
      sent.map((s) => s.to),
      ["staff@trinity.test", "spe@trinity.test", "dealer@abc.test"]
    );
    assert.ok(sent.every((s) => s.subject.includes("Order booked")));
  });

  it("does nothing when email delivery is not configured", async () => {
    let called = false;
    await notifyOrderStatusChange(
      {
        orderId: "o1",
        orderReference: "DO-1",
        dealerName: "A",
        dealerOrganizationId: "org1",
        from: "DRAFT",
        to: "SUBMITTED",
      },
      {
        configured: () => false,
        staffEmails: async () => ["a@test"],
        dealerEmails: async () => ["b@test"],
        send: async () => {
          called = true;
        },
      }
    );
    assert.equal(called, false);
  });
});
