import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { confirmedPaymentActivity, paymentTasks, type WaitingAdvancePayment, type WaitingPaymentOrder } from "./staff-home";

const at = (minutes: number) => new Date(Date.UTC(2026, 10, 19, 9, minutes));
const order = (n: number, payments: Partial<WaitingPaymentOrder["payments"][number]>[]): WaitingPaymentOrder => ({
  id: `o${n}`,
  reference: `DO-2026-00000${n}`,
  dealerName: `Dealer ${n} Ltd`,
  payments: payments.map((p) => ({
    amount: "100.00",
    method: "MANUAL",
    bankAccountNumber: "1289725640",
    odooState: null,
    odooError: null,
    createdAt: at(0),
    ...p,
  })),
});

describe("paymentTasks", () => {
  it("lists one row per order, newest waiting payment first, linking to its payment review page", () => {
    const tasks = paymentTasks([order(1, [{ createdAt: at(1) }]), order(2, [{ createdAt: at(5) }])]);
    assert.deepEqual(tasks.map((t) => t.key), ["pay-o2", "pay-o1"]);
    assert.equal(tasks[0].title, "DO-2026-000002 · Dealer 2 Ltd");
    assert.equal(tasks[0].actionHref, "/intelligence/retail/orders/o2/payment");
    assert.equal(tasks[0].actionLabel, "Review →");
    assert.equal(tasks[0].badge, "1 waiting");
  });

  it("describes each payment and says when a draft is in Odoo", () => {
    const [task] = paymentTasks([
      order(1, [
        { amount: "250000.00", method: "MPESA_CODE", bankAccountNumber: null, odooState: "posted" },
        { amount: "600000.00", odooState: "draft" },
      ]),
    ]);
    assert.equal(task.description, "KES 250,000 by M-PESA · KES 600,000 manual (KCB) · Draft in Odoo");
    assert.equal(task.badge, "2 waiting");
    assert.equal(task.badgeTone, "pending");
  });

  it("flags an Odoo error on the row", () => {
    const [task] = paymentTasks([order(1, [{ amount: "6618499.98", bankAccountNumber: "1080281394514", odooError: "Odoo could not be reached." }])]);
    assert.equal(task.badge, "Odoo error");
    assert.equal(task.badgeTone, "overdue");
    assert.equal(task.description, "KES 6,618,499.98 manual (Equity) · Not in Odoo yet");
  });

  it("shows at most five orders", () => {
    assert.equal(paymentTasks(Array.from({ length: 7 }, (_, i) => order(i + 1, [{}]))).length, 5);
  });

  it("lists a waiting advance beside order payments and opens its receipt page", () => {
    const advance: WaitingAdvancePayment = {
      id: "ap1",
      reference: "AP-2026-000058",
      dealerName: "ABC Supplies Limited",
      amount: "1500000.00",
      method: "MANUAL",
      bankAccountNumber: "1080281394514",
      odooState: null,
      odooError: null,
      createdAt: at(9),
    };
    const tasks = paymentTasks([order(1, [{ createdAt: at(2) }])], [advance]);
    assert.equal(tasks[0].key, "adv-ap1");
    assert.equal(tasks[0].title, "AP-2026-000058 · ABC Supplies Limited");
    assert.equal(tasks[0].description, "KES 1,500,000 manual (Equity) · Advance · Not in Odoo yet");
    assert.equal(tasks[0].badge, "1 waiting");
    assert.equal(tasks[0].actionHref, "/intelligence/retail/customer-credit/advances/ap1");
    assert.equal(tasks[1].actionHref, "/intelligence/retail/orders/o1/payment");
  });
});

describe("confirmedPaymentActivity", () => {
  it("describes an order payment from the order's dealer", () => {
    const item = confirmedPaymentActivity({
      id: "pay1",
      reference: null,
      createdAt: at(1),
      order: { reference: "DO-2026-000060", dealerOrganization: { name: "ABC Supplies Limited" } },
      dealerOrganization: null,
    });
    assert.equal(item.text, "ABC Supplies Limited has just paid for DO-2026-000060");
    assert.equal(item.href, "/intelligence/retail/orders?q=DO-2026-000060");
  });

  it("describes a receipted advance when the payment has no order", () => {
    const item = confirmedPaymentActivity({
      id: "ap1",
      reference: "AP-2026-000001",
      createdAt: at(2),
      order: null,
      dealerOrganization: { name: "ABC Supplies Limited" },
    });
    assert.equal(item.text, "ABC Supplies Limited has just paid an advance (AP-2026-000001)");
    assert.equal(item.href, "/intelligence/retail/customer-credit/advances/ap1");
  });
});
