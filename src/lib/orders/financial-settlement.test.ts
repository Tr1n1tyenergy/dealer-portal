import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeOrderSettlement,
  isVerifiedReceipt,
  unavailableExternalCredit,
  verifiedExternalCredit,
} from "./financial-settlement";

describe("financial settlement", () => {
  it("excludes pending payments from verified settlement", () => {
    const s = computeOrderSettlement({
      pfiAmount: "1990000.00",
      payments: [
        { amount: "1000000.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" },
        { amount: "1000000.00", status: "SUBMITTED" },
      ],
      externalCredit: unavailableExternalCredit(),
    });
    assert.equal(s.receiptedCents, 100_000_000);
    assert.equal(s.pendingCents, 100_000_000);
    assert.equal(s.outstandingCents, 99_000_000);
    assert.equal(s.financiallyEligibleForBooking, false);
  });

  it("books eligibility from R+A only (not raw C)", () => {
    const s = computeOrderSettlement({
      pfiAmount: "1990000.00",
      payments: [
        { amount: "1000000.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" },
        { amount: "1000000.00", status: "CONFIRMED", odooPaymentId: 2, odooState: "posted" },
      ],
      additionalCreditCents: 50_000_000,
      externalCredit: verifiedExternalCredit({
        prepaymentAvailable: "500000.00",
        prepaymentReserved: "0.00",
        verifiedAt: new Date().toISOString(),
        allocatable: true,
      }),
    });
    assert.equal(s.financiallyEligibleForBooking, true);
    assert.equal(s.orderSurplusCents, 1_000_000);
    assert.equal(s.additionalCreditCents, 50_000_000);
    assert.equal(s.externalCredit.allocatable, true);
  });

  it("includes committed allocation A in booking eligibility", () => {
    const s = computeOrderSettlement({
      pfiAmount: "100.00",
      payments: [{ amount: "60.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" }],
      allocatedCreditCents: 40_00,
      additionalCreditCents: 999_00,
    });
    assert.equal(s.actualSettledCents, 100_00);
    assert.equal(s.financiallyEligibleForBooking, true);
    assert.equal(s.outstandingCents, 0);
  });

  it("does not book on C alone without A", () => {
    const s = computeOrderSettlement({
      pfiAmount: "100.00",
      payments: [{ amount: "40.00", status: "CONFIRMED", odooPaymentId: 1, odooState: "posted" }],
      allocatedCreditCents: 0,
      additionalCreditCents: 100_00,
    });
    assert.equal(s.financiallyEligibleForBooking, false);
    assert.equal(s.additionalCreditRequiredCents, 60_00);
  });

  it("rejects unposted odoo payments as verified receipts", () => {
    assert.equal(
      isVerifiedReceipt({ amount: "10.00", status: "CONFIRMED", odooPaymentId: 9, odooState: "draft" }),
      false
    );
    assert.equal(
      isVerifiedReceipt({ amount: "10.00", status: "CONFIRMED", odooPaymentId: 9, odooState: "posted" }),
      true
    );
  });
});
