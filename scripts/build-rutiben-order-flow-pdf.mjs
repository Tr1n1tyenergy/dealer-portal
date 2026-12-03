import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const root = path.resolve("docs/presentations/order-process-flow");
const shots = path.join(root, "rutiben-screenshots");
const out = path.join(root, "Trinity-Rutiben-Order-Process.pdf");

const steps = [
  ["01-access.png", "Step 1 — Access page", "Access gateway with Staff, Dealer and Depot portals. Choose Dealer Portal for Rutiben."],
  ["02-dealer-login.png", "Step 2 — Dealer login", "Sign in with Rutiben dealer credentials on the Dealer Portal."],
  ["03-dealer-home.png", "Step 3 — Rutiben homepage", "First screen after login: Rutiben dashboard with Place an Order."],
  ["04-place-order.png", "Step 4 — Place order", "Kabati Kitui station, PMS/AGO litres, and driver record selected."],
  ["05-review-order.png", "Step 5 — Review order", "Final review of volumes, driver and estimated amount before submit."],
  ["06-awaiting-payment.png", "Step 6 — Awaiting payment", "DO-2026-000023 for Rutiben shows Awaiting Payment with PFI ready."],
  ["07-pfi-document.png", "Step 7 — View PFI", "Pro Forma Invoice for the live Rutiben order (Odoo S01477)."],
  ["08-pay-pfi-popup.png", "Step 8 — Pay for this PFI", "Enter bank reference, choose Trinity bank account, submit payment confirmation."],
  ["09-awaiting-payment-confirmation.png", "Step 9 — Awaiting confirmation", "Order waits for staff verification before booking."],
  ["10-staff-home.png", "Step 10 — Staff home", "Staff dashboard highlights items needing attention."],
  ["11-staff-payment-receipt.png", "Step 11 — Payment receipt preview", "Staff review Rutiben payment mapped to the linked Odoo customer before receipting."],
  ["12-dealer-booked.png", "Step 12 — Dealer booked order", "Rutiben order page after booking with documents progressing to depot."],
  ["13-kra-invoice.png", "Step 13 — KRA / eTIMS invoice", "Sample real Rutiben eTIMS tax invoice from Odoo records (shown because live KRA was not posted for this walkthrough)."],
  ["14-depot-booked-docs.png", "Step 14 — Depot booked documents", "Depot sees Gate Pass, Loading Order and Sales Order attached for Rutiben."],
  ["15-loading-order.png", "Step 15 — Loading order", "Actual loading order document opened from the booked order."],
  ["16-gate-pass.png", "Step 16 — Gate pass", "Actual gate pass document opened from the booked order."],
  ["17-sales-order.png", "Step 17 — Sales order", "Sales order / commercial document opened from the booked order."],
  ["18-depot-release.png", "Step 18 — Release truck", "Depot release control updates the order to On the Way."],
  ["19-stock-receipt.png", "Step 19 — Stock receipt", "Rutiben enters received litres; submitting completes the order."],
];

const doc = new PDFDocument({ size: "LETTER", layout: "landscape", margins: { top: 28, bottom: 28, left: 32, right: 32 } });
doc.pipe(fs.createWriteStream(out));
const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

doc.fillColor("#1A2F6B").font("Helvetica-Bold").fontSize(26).text("Trinity Retail Intelligence", { align: "center" });
doc.moveDown(0.3);
doc.fillColor("#333").font("Helvetica").fontSize(14).text("Rutiben Agencies Limited — end-to-end order process", { align: "center" });
doc.moveDown(0.6);
doc.fillColor("#555").fontSize(10).text(
  "Full-screen localhost screenshots for live Rutiben order DO-2026-000023. KRA page uses a real Rutiben eTIMS sample from Odoo.",
  { align: "center", width: pageW },
);

for (const [file, title, body] of steps) {
  doc.addPage();
  doc.fillColor("#1A2F6B").font("Helvetica-Bold").fontSize(15).text(title, { width: pageW });
  doc.moveDown(0.3);
  const imgPath = path.join(shots, file);
  const textReserve = 78;
  const maxH = doc.page.height - doc.page.margins.top - doc.page.margins.bottom - 40 - textReserve;
  if (fs.existsSync(imgPath) && fs.statSync(imgPath).size > 1000) {
    const fitted = doc.openImage(imgPath);
    const scale = Math.min(pageW / fitted.width, maxH / fitted.height);
    const w = fitted.width * scale;
    const h = fitted.height * scale;
    const x = doc.page.margins.left + (pageW - w) / 2;
    doc.image(imgPath, x, doc.y, { width: w, height: h });
    doc.y += h + 8;
  } else {
    doc.fillColor("#AA0000").fontSize(11).text(`[Missing ${file}]`);
    doc.moveDown();
  }
  doc.fillColor("#222").font("Helvetica").fontSize(10).text(body, { width: pageW });
}

doc.end();
console.log("Wrote", out);
