import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { orderIsBooked } from "./booked-docs";
import { renderPaymentConfirmationPdf, renderQuotationPdf } from "./booked-docs-pdf";

describe("orderIsBooked", () => {
  it("is false before booking and true from Order booked onward", () => {
    assert.equal(orderIsBooked("PAYMENT_CONFIRMED"), false);
    assert.equal(orderIsBooked("AWAITING_PAYMENT"), false);
    assert.equal(orderIsBooked("ORDER_BOOKED"), true);
    assert.equal(orderIsBooked("DEPOT_DOCS_RECEIVED"), true);
    assert.equal(orderIsBooked("DELIVERED"), true);
  });
});

describe("booked document PDFs", () => {
  it("renders a sales quotation PDF", async () => {
    const pdf = await renderQuotationPdf({
      reference: "DO-2026-000031",
      quotationNumber: "S01497",
      dealerName: "ABC Supplies Limited",
      stationName: "ABC Station",
      orderedAt: new Date("2026-12-04T06:49:00Z"),
      amountDue: "878280.00",
      lines: [
        { product: "PMS", quantityLitres: 2000, unitPriceExVat: "180.00" },
        { product: "AGO", quantityLitres: 2000, unitPriceExVat: "175.00" },
      ],
    });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  });

  it("renders a payment confirmation PDF", async () => {
    const pdf = await renderPaymentConfirmationPdf({
      reference: "DO-2026-000031",
      dealerName: "ABC Supplies Limited",
      stationName: "ABC Station",
      confirmedAt: new Date("2026-12-04T06:51:00Z"),
      totalConfirmed: "878280.00",
      payments: [
        {
          amount: "878280.00",
          method: "MANUAL",
          bankReference: "SO098678TYU",
          mpesaCode: null,
          confirmedAt: new Date("2026-12-04T06:51:00Z"),
        },
      ],
    });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  });
});
