import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { summarizeAdvancePayments } from "@/lib/orders/advance-payments";
import { paymentClaimKey } from "@/lib/orders/payments";
import { standalonePrepaymentSupported } from "@/lib/integrations/odoo/standalone-prepayment";

describe("advance payment metrics", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const recent = new Date("2026-12-10T12:00:00Z");
  const old = new Date("2026-01-01T12:00:00Z");

  it("counts pending payments outside the date range and keeps them out of receipted totals", () => {
    const metrics = summarizeAdvancePayments(
      [
        { status: "SUBMITTED", amount: "1000.00", createdAt: old },
        { status: "VERIFICATION", amount: "500.50", createdAt: recent },
        { status: "CONFIRMED", amount: "2000.00", createdAt: recent },
        { status: "CONFIRMED", amount: "9000.00", createdAt: old },
        { status: "REJECTED", amount: "25.00", createdAt: recent },
      ],
      new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    );
    assert.equal(metrics.pendingCount, 2);
    assert.equal(metrics.pendingCents, 150050);
    assert.equal(metrics.receiptedCount, 1);
    assert.equal(metrics.receiptedCents, 200000);
    assert.equal(metrics.rejectedCount, 1);
    assert.equal(metrics.rejectedCents, 2500);
  });

  it("uses one bank claim key for order payments and advance payments", () => {
    const orderKey = paymentClaimKey({
      method: "MANUAL",
      bankAccountNumber: "1080281394514",
      bankReference: "eqty8f4k2d91",
    });
    const advanceKey = paymentClaimKey({
      method: "MANUAL",
      bankAccountNumber: "1080281394514",
      bankReference: "EQTY8F4K2D91",
    });
    assert.equal(orderKey, advanceKey);
    assert.equal(orderKey, "BANK:1080281394514:EQTY8F4K2D91");
  });
});

describe("standalone prepayment gate", () => {
  it("allows a customer prepayment with no sale order after fields_get", () => {
    assert.equal(standalonePrepaymentSupported(), true);
  });
});

describe("Pay PFI banner", () => {
  it("uses Trinity blue #3551A5 for the full PFI amount banner", () => {
    const css = readFileSync(new URL("../../components/dealer/pay-pfi-panel.css", import.meta.url), "utf8");
    const block = css.slice(css.indexOf(".pay-modal__amount--full {"));
    assert.match(block.slice(0, 400), /background:\s*#3551a5/i);
    assert.match(block, /\.pay-modal__amount--full \.pay-modal__amount-value \{\s*color:\s*#ffcc00/);
  });
});

describe("order payment review navigation", () => {
  it("opens the full payment page instead of the confirm popup", () => {
    const source = readFileSync(new URL("../../components/staff/staff-order-actions.tsx", import.meta.url), "utf8");
    assert.match(source, /\/payment\?payment=/);
    assert.doesNotMatch(source, /ConfirmPaymentModal/);
  });
});
