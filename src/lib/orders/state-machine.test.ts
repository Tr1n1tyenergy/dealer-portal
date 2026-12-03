import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertTransition,
  canTransition,
  dealerStatusLabel,
  dealerTrackerSteps,
  paymentStepDetail,
  DEALER_TRACKER_STEPS,
  ignoreStaleTransition,
  StaleOrderTransition,
} from "./state-machine";

describe("order state machine", () => {
  it("rejects jumping from submitted to delivered", () => {
    assert.equal(canTransition("SUBMITTED", "DELIVERED"), false);
    assert.throws(() => assertTransition("SUBMITTED", "DELIVERED"));
  });

  it("allows the commercial path through payment confirmation", () => {
    assert.equal(canTransition("SUBMITTED", "ODOO_SYNC_PENDING"), true);
    assert.equal(canTransition("ODOO_SYNC_PENDING", "QUOTATION_READY"), true);
    assert.equal(canTransition("QUOTATION_READY", "PFI_PENDING"), true);
    assert.equal(canTransition("PFI_ISSUED", "AWAITING_PAYMENT"), true);
    assert.equal(canTransition("PAYMENT_CONFIRMED", "ORDER_BOOKED"), true);
    assert.equal(canTransition("KRA_INVOICE_RECEIVED", "DEPOT_DOCS_RECEIVED"), true);
    assert.equal(canTransition("LOADING", "IN_TRANSIT"), true);
  });

  it("blocks dispatch before loading is complete", () => {
    assert.equal(canTransition("LOADING", "DISPATCHED"), false);
    assert.equal(canTransition("LOADED", "DISPATCHED"), true);
  });

  it("blocks booking before payment is confirmed", () => {
    assert.equal(canTransition("AWAITING_PAYMENT", "ORDER_BOOKED"), false);
    assert.equal(canTransition("PAYMENT_CONFIRMED", "ORDER_BOOKED"), true);
  });

  it("hides internal sync statuses from dealers", () => {
    assert.equal(dealerStatusLabel("SUBMITTED"), "Order Submitted");
    assert.equal(dealerStatusLabel("ODOO_SYNC_PENDING"), "Quotation Processing");
    assert.equal(dealerStatusLabel("ODOO_SYNC_FAILED"), "Quotation Processing");
  });
});

describe("ignoreStaleTransition", () => {
  it("treats a click that lost the race as already done", async () => {
    const result = await ignoreStaleTransition(async () => {
      throw new StaleOrderTransition("PAYMENT_VERIFICATION", "PAYMENT_CONFIRMED");
    });
    assert.equal(result, null);
  });

  it("returns the result of a transition that succeeds", async () => {
    assert.equal(await ignoreStaleTransition(async () => "moved"), "moved");
  });

  it("still surfaces every other error", async () => {
    await assert.rejects(
      ignoreStaleTransition(async () => assertTransition("SUBMITTED", "DELIVERED")),
      { name: "InvalidOrderTransition" }
    );
  });
});

describe("dealerTrackerSteps", () => {
  const states = (status: Parameters<typeof dealerTrackerSteps>[0]) =>
    dealerTrackerSteps(status).steps.map((step) => step.state);
  const noteOf = (status: Parameters<typeof dealerTrackerSteps>[0]) =>
    dealerTrackerSteps(status).steps.find((step) => step.state === "active" || step.state === "attention")
      ?.note ?? null;

  it("has six tracker steps without a separate Loading stage", () => {
    assert.deepEqual(
      DEALER_TRACKER_STEPS.map((step) => step.label),
      ["Order Submitted", "Quotation & PFI", "Payment", "Order booked", "Loading", "Completed"],
    );
  });

  it("marks the step being waited on as active, earlier steps done, later pending", () => {
    const pending = "pending";
    assert.deepEqual(states("SUBMITTED"), ["done", "active", pending, pending, pending, pending]);
    for (const status of ["ODOO_SYNC_PENDING", "QUOTATION_CREATING", "QUOTATION_READY", "PFI_PENDING"] as const) {
      assert.deepEqual(states(status), ["done", "active", pending, pending, pending, pending], status);
      assert.equal(noteOf(status), "Preparing", status);
    }
    assert.equal(noteOf("SUBMITTED"), "Preparing");
  });

  it("shows the PFI step done and payment active once the PFI is out", () => {
    for (const status of ["PFI_ISSUED", "AWAITING_PAYMENT"] as const) {
      assert.deepEqual(states(status), ["done", "done", "active", "pending", "pending", "pending"], status);
      assert.equal(noteOf(status), "Awaiting payment", status);
    }
    for (const status of ["PAYMENT_SUBMITTED", "PAYMENT_VERIFICATION"] as const) {
      assert.deepEqual(states(status), ["done", "done", "active", "pending", "pending", "pending"], status);
      assert.equal(noteOf(status), "Verifying", status);
    }
  });

  it("walks booking, KRA, then loading, and renames loading once the truck is released", () => {
    assert.deepEqual(states("PAYMENT_CONFIRMED"), ["done", "done", "done", "active", "pending", "pending"]);
    const labelOf = (status: Parameters<typeof dealerTrackerSteps>[0]) =>
      dealerTrackerSteps(status).steps.find((step) => step.state === "active")?.label;
    assert.equal(labelOf("PAYMENT_CONFIRMED"), "Order booked");
    assert.equal(noteOf("PAYMENT_CONFIRMED"), "Booking the order");
    assert.equal(labelOf("ORDER_BOOKED"), "Order booked");
    assert.equal(labelOf("WAITING_KRA_INVOICE"), "Waiting for KRA invoice");
    assert.equal(labelOf("KRA_INVOICE_RECEIVED"), "KRA invoice received");
    // Once docs land at the depot, booked is done and Loading is in progress.
    assert.deepEqual(states("DEPOT_DOCS_RECEIVED"), ["done", "done", "done", "done", "active", "pending"]);
    assert.equal(labelOf("DEPOT_DOCS_RECEIVED"), "Loading");
    for (const status of ["RELEASED_TO_DEPOT", "LOADING", "LOADED"] as const) {
      assert.deepEqual(states(status), ["done", "done", "done", "done", "active", "pending"], status);
      assert.equal(labelOf(status), "Loading", status);
    }
    assert.deepEqual(states("DISPATCHED"), ["done", "done", "done", "done", "active", "pending"]);
    assert.deepEqual(states("IN_TRANSIT"), ["done", "done", "done", "done", "active", "pending"]);
    assert.equal(labelOf("IN_TRANSIT"), "On the way");
  });

  it("marks every step done once delivered or closed", () => {
    for (const status of ["DELIVERED", "CLOSED"] as const) {
      assert.deepEqual(states(status), Array(6).fill("done"), status);
      assert.equal(dealerTrackerSteps(status).stopped, null);
    }
  });

  it("flags the affected step instead of jumping back to the start", () => {
    assert.deepEqual(states("ODOO_SYNC_FAILED"), ["done", "attention", "pending", "pending", "pending", "pending"]);
    assert.deepEqual(states("PAYMENT_EXCEPTION"), ["done", "done", "attention", "pending", "pending", "pending"]);
    assert.deepEqual(states("STOCK_EXCEPTION"), ["done", "done", "done", "done", "attention", "pending"]);
    assert.deepEqual(states("DELIVERY_EXCEPTION"), ["done", "done", "done", "done", "attention", "pending"]);
    assert.deepEqual(states("REQUIRES_AMENDMENT"), ["attention", "pending", "pending", "pending", "pending", "pending"]);
    assert.equal(noteOf("PAYMENT_EXCEPTION"), "Needs attention");
  });

  it("stops the tracker for cancelled and rejected orders", () => {
    assert.equal(dealerTrackerSteps("CANCELLED").stopped, "Order cancelled");
    assert.equal(dealerTrackerSteps("REJECTED").stopped, "Order rejected");
    assert.deepEqual(states("CANCELLED"), Array(6).fill("stopped"));
    assert.equal(dealerTrackerSteps("AWAITING_PAYMENT").stopped, null);
  });
});

describe("paymentStepDetail", () => {
  it("says how much is paid while an order is part paid", () => {
    assert.equal(
      paymentStepDetail({ totalCents: 736214400, confirmedCents: 300000000, waitingCents: 0, balanceCents: 436214400 }),
      "Part paid: KES 3M of 7.36M"
    );
    assert.equal(
      paymentStepDetail({ totalCents: 100000, confirmedCents: 40000, waitingCents: 0, balanceCents: 60000 }),
      "Part paid: KES 400 of 1,000"
    );
  });

  it("says nothing before the first confirmed payment or once fully paid", () => {
    assert.equal(paymentStepDetail({ totalCents: 100, confirmedCents: 0, waitingCents: 50, balanceCents: 50 }), null);
    assert.equal(paymentStepDetail({ totalCents: 100, confirmedCents: 100, waitingCents: 0, balanceCents: 0 }), null);
  });
});
