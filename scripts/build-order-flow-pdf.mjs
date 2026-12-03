/**
 * Build landscape PDF matching the order-process Word presentation pages.
 */
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const root = path.resolve("docs/presentations/order-process-flow");
const shots = path.join(root, "screenshots");
const out = path.join(root, "Trinity-Order-Process.pdf");

const steps = [
  {
    file: "01-access.png",
    title: "Step 1 — Access page",
    body: "Open Trinity Retail Intelligence at the Access gateway. This is the first screen every user sees before signing in. It presents three secure portals: Trinity Staff, Dealer Portal, and Depot & Operations. Result: you choose the portal that matches your role and continue to that login.",
  },
  {
    file: "02-dealer-login.png",
    title: "Step 2 — Dealer login",
    body: "From Access, choose Dealer Portal. Enter your dealer email and password. Authentication is portal-scoped. Result: a successful sign-in routes you into the Dealer Portal.",
  },
  {
    file: "03-dealer-home.png",
    title: "Step 3 — Dealer homepage after login",
    body: "Immediately after login you land on the dealer homepage. Outstanding PFIs, recent orders, and Place an Order are visible. Result: a clear starting point to place or continue an order.",
  },
  {
    file: "04-place-order.png",
    title: "Step 4 — Place order (quantities & driver)",
    body: "On Create Fuel Order choose station and delivery date, enter PMS and AGO litres, and select the driver/truck record. Result: the draft is ready for Review Order.",
  },
  {
    file: "05-review-order.png",
    title: "Step 5 — Review order before submit",
    body: "Review Order shows station, delivery date, PMS/AGO volumes, and selected drivers. Result: Submit Order creates the dealer order and starts quotation/PFI processing.",
  },
  {
    file: "06-awaiting-payment.png",
    title: "Step 6 — Order submitted · Awaiting payment",
    body: "Order detail shows Awaiting Payment once the PFI is ready, with available documents listed. Result: the dealer can view the PFI and confirm payment.",
  },
  {
    file: "07-pfi-document.png",
    title: "Step 7 — View PFI document",
    body: "View PFI opens the Pro Forma Invoice PDF with products, volumes, pricing, and Trinity bank details. Result: the dealer pays against this PFI then returns to submit confirmation.",
  },
  {
    file: "08-pay-pfi-popup.png",
    title: "Step 8 — Pay for this PFI",
    body: "Pay for this PFI opens the confirmation panel. Enter bank reference, choose the bank account paid into, and submit. Result: staff are notified; the order awaits payment confirmation.",
  },
  {
    file: "09-awaiting-payment-confirmation.png",
    title: "Step 9 — Awaiting payment confirmation",
    body: "After payment confirmation the tracker shows awaiting payment confirmation. Booking waits until staff receipt the payment. Result: Trinity staff verify and receipt in Odoo.",
  },
  {
    file: "10-staff-home.png",
    title: "Step 10 — Staff home · items needing attention",
    body: "Staff land on retail home highlighting payments and orders needing attention. Result: staff open the payment that needs receipting.",
  },
  {
    file: "11-staff-payment-receipt.png",
    title: "Step 11 — Confirm payment & receipt into Odoo",
    body: "Payment Review previews what will be receipted into Odoo. Confirming posts the receipt, books the order, and releases documents. Result: KRA invoice, sale order, loading order, and gate pass are issued.",
  },
  {
    file: "12-dealer-kra-invoice.png",
    title: "Step 12 — Dealer order after booking (KRA invoice)",
    body: "On the dealer order page after booking, documents including the KRA/eTIMS invoice are available. Result: the dealer has the fiscal invoice while the order moves to depot loading.",
  },
  {
    file: "13c-depot-booked-docs.png",
    title: "Step 13 — Depot view of booked order documents",
    body: "The depot manager sees the loading order, gate pass, and sale order attached when the order was booked. Result: the depot can load against the booked sale.",
    alt: "13-depot-home.png",
  },
  {
    file: "14-depot-order-release.png",
    title: "Step 14 — Depot order detail · release truck",
    body: "On the depot order page, Release Truck after loading updates the order to On the Way. Result: the load is dispatched for station receipt.",
  },
  {
    file: "15-stock-receipt.png",
    title: "Step 15 — Dealer stock receipt · order completed",
    body: "On Stock Receipt the dealer enters litres received into tanks. Submitting marks the order Completed. Result: the full lifecycle from Access through payment, booking, release, and receipt is closed.",
  },
];

function resolveShot(step) {
  const primary = path.join(shots, step.file);
  if (fs.existsSync(primary) && fs.statSync(primary).size > 1000) return primary;
  if (step.alt) {
    const alt = path.join(shots, step.alt);
    if (fs.existsSync(alt) && fs.statSync(alt).size > 1000) return alt;
  }
  return null;
}

const doc = new PDFDocument({
  size: "LETTER",
  layout: "landscape",
  margins: { top: 28, bottom: 28, left: 32, right: 32 },
});
doc.pipe(fs.createWriteStream(out));

const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

// Cover
doc
  .fillColor("#1A2F6B")
  .font("Helvetica-Bold")
  .fontSize(28)
  .text("Trinity Retail Intelligence", { align: "center" });
doc.moveDown(0.4);
doc
  .fillColor("#333333")
  .font("Helvetica")
  .fontSize(16)
  .text("End-to-end dealer order process", { align: "center" });
doc.moveDown(0.8);
doc
  .fillColor("#444444")
  .fontSize(11)
  .text(
    "Step-by-step walkthrough with full-screen desktop screenshots from localhost. Each page is one process step: screenshot, what happens, and the result.",
    { align: "center", width: pageW },
  );

for (const step of steps) {
  doc.addPage();
  doc.fillColor("#1A2F6B").font("Helvetica-Bold").fontSize(16).text(step.title, { width: pageW });
  doc.moveDown(0.35);

  const img = resolveShot(step);
  const textReserve = 92;
  const maxH = doc.page.height - doc.page.margins.top - doc.page.margins.bottom - 50 - textReserve;
  if (img) {
    const fitted = doc.openImage(img);
    const scale = Math.min(pageW / fitted.width, maxH / fitted.height);
    const w = fitted.width * scale;
    const h = fitted.height * scale;
    const x = doc.page.margins.left + (pageW - w) / 2;
    doc.image(img, x, doc.y, { width: w, height: h });
    doc.y += h + 10;
  } else {
    doc.fillColor("#AA0000").fontSize(12).text(`[Missing screenshot: ${step.file}]`);
    doc.moveDown();
  }

  doc.fillColor("#222222").font("Helvetica").fontSize(10).text(step.body, {
    width: pageW,
    align: "left",
  });
}

doc.end();
console.log("Wrote", out);
