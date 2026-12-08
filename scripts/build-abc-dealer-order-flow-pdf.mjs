import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const root = path.resolve("docs/presentations/order-process-flow");
const shots = path.join(root, "abc-dealer-screenshots");
const out = path.join(root, "Trinity-ABC-Dealer-Order-Process.pdf");

const steps = [
  ["01-invite-set-password.png", "Step 1 — Invite email · set password", "Dealers open the invite link from email and set their Dealer Portal password on this activation page."],
  ["02-access.png", "Step 2 — Access page", "Access gateway with Staff, Dealer and Depot portals. Choose Dealer Portal for ABC Supplies Limited."],
  ["03-dealer-login.png", "Step 3 — Dealer login", "Sign in with the ABC dealer email and the password set during activation."],
  ["04-dealer-home.png", "Step 4 — ABC homepage", "First screen after login: ABC Supplies Limited dashboard with Place an Order."],
  ["05-place-order.png", "Step 5 — Place order", "ABC Station, PMS/AGO litres, and driver record selected."],
  ["06-review-order.png", "Step 6 — Review order", "Final review of volumes, driver and estimated amount before submit."],
  ["07-awaiting-payment.png", "Step 7 — Awaiting payment", "ABC order shows Awaiting Payment with PFI ready."],
  ["08-pfi-document.png", "Step 8 — View PFI", "Pro Forma Invoice for the live ABC order with Equity Bank details."],
  ["09-pay-pfi-popup.png", "Step 9 — Pay for this PFI", "Enter bank reference, choose Trinity Equity account, submit payment confirmation."],
  ["10-awaiting-payment-confirmation.png", "Step 10 — Awaiting confirmation", "Order waits for staff verification before booking."],
  ["11-dealer-booked.png", "Step 11 — Dealer booked order", "ABC order page after booking with documents progressing."],
  ["12-etims-invoice.png", "Step 12 — KRA / eTIMS invoice", "eTIMS tax invoice opened from dealer Documents."],
  ["13-sales-order.png", "Step 13 — Sales order", "Sales order document opened from the booked ABC order."],
  ["14-loading-order.png", "Step 14 — Loading order", "Loading order document issued with the booked document pack."],
  ["15-gate-pass.png", "Step 15 — Gate pass", "Gate pass document issued with the booked document pack."],
  ["16-on-the-way.png", "Step 16 — On the way", "After truck release, ABC tracks the load as On the Way to ABC Station."],
  ["17-stock-receipt.png", "Step 17 — Stock receipt", "ABC enters received litres; Receipt stock completes the order."],
];

const CENTURY =
  "/System/Library/PrivateFrameworks/FontServices.framework/Versions/A/Resources/Fonts/ApplicationSupport/CenturyGothic.ttc";

const doc = new PDFDocument({ size: "LETTER", layout: "landscape", margins: { top: 28, bottom: 28, left: 32, right: 32 } });
doc.pipe(fs.createWriteStream(out));
if (fs.existsSync(CENTURY)) {
  doc.registerFont("CenturyGothic", CENTURY, "CenturyGothic");
  doc.registerFont("CenturyGothic-Bold", CENTURY, "CenturyGothic-Bold");
}
const font = fs.existsSync(CENTURY) ? "CenturyGothic" : "Helvetica";
const fontBold = fs.existsSync(CENTURY) ? "CenturyGothic-Bold" : "Helvetica-Bold";
const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

doc.fillColor("#1A2F6B").font(fontBold).fontSize(26).text("Trinity Retail Intelligence", { align: "center" });
doc.moveDown(0.3);
doc.fillColor("#333").font(font).fontSize(14).text("ABC Supplies Limited — dealer portal order process", { align: "center" });
doc.moveDown(0.6);
doc.fillColor("#555").fontSize(11).text(
  "Dealer-facing walkthrough only. Production HD screenshots (13.3\" MacBook Pro) for ABC Supplies Limited / ABC Station.",
  { align: "center", width: pageW },
);

for (const [file, title, body] of steps) {
  doc.addPage();
  doc.fillColor("#1A2F6B").font(fontBold).fontSize(15).text(title, { width: pageW });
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
    doc.fillColor("#AA0000").font(font).fontSize(11).text(`[Missing ${file}]`);
    doc.moveDown();
  }
  doc.fillColor("#222").font(font).fontSize(11).text(body, { width: pageW });
}

doc.end();
console.log("Wrote", out);
