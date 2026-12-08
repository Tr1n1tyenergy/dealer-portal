import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const root = path.resolve("docs/presentations/order-process-flow");
const dealer = path.join(root, "abc-dealer-screenshots");
const cs = path.join(root, "abc-cs-screenshots");
const out = path.join(root, "Trinity-ABC-Customer-Service-Order-Process.pdf");

const steps = [
  ["01-invite-set-password.png", "Step 1 — Invite · set password", "Dealer opens the invite link and sets the Dealer Portal password."],
  ["02-access.png", "Step 2 — Access page", "Access gateway for Staff, Dealer and Depot portals."],
  ["03-dealer-login.png", "Step 3 — Dealer login", "ABC Supplies Limited signs in on the Dealer Portal."],
  ["04-dealer-home.png", "Step 4 — Dealer homepage", "ABC homepage with Place an Order."],
  ["05-place-order.png", "Step 5 — Place order", "ABC Station, PMS/AGO and driver selected."],
  ["06-review-order.png", "Step 6 — Review order", "Final review before submit."],
  ["07-awaiting-payment.png", "Step 7 — Awaiting payment", "Order waiting for PFI payment."],
  ["08-pfi-document.png", "Step 8 — View PFI", "Equity-only Pro Forma Invoice for ABC."],
  ["09-pay-pfi-popup.png", "Step 9 — Pay for this PFI", "Dealer submits payment confirmation."],
  ["10-awaiting-payment-confirmation.png", "Step 10 — Awaiting confirmation", "Dealer waits while staff review payment."],
  ["11-staff-login.png", "Step 11 — Staff login", "Customer service signs in to Trinity Staff."],
  ["12-staff-home.png", "Step 12 — Staff home", "Retail home highlights payments needing attention."],
  ["13-staff-payment-confirm.png", "Step 13 — Confirm Payment & Receipt", "Staff map and receipt the ABC payment into Odoo."],
  ["11-dealer-booked.png", "Step 14 — Dealer after booking", "Dealer order shows documents progressing after booking."],
  ["12-etims-invoice.png", "Step 15 — eTIMS invoice", "KRA/eTIMS invoice for ABC SUPPLIES LIMITED."],
  ["13-sales-order.png", "Step 16 — Sales order", "Sales order document after booking."],
  ["18-depot-login.png", "Step 17 — Depot login", "Depot manager signs in to Depot & Operations."],
  ["19-depot-order-docs.png", "Step 18 — Depot order docs", "Lake Oil order with gate pass, loading order and sales order."],
  ["14-loading-order.png", "Step 19 — Loading order", "Loading order document for the ABC load."],
  ["15-gate-pass.png", "Step 20 — Gate pass", "Gate pass for truck exit."],
  ["20-depot-release.png", "Step 21 — Release truck", "Depot confirms release; order goes On the Way."],
  ["16-on-the-way.png", "Step 22 — On the way", "Dealer tracker shows delivery in transit."],
  ["17-stock-receipt.png", "Step 23 — Stock receipt", "Dealer receipts litres and completes the order."],
];

function resolve(file) {
  for (const folder of [cs, dealer]) {
    const p = path.join(folder, file);
    if (fs.existsSync(p) && fs.statSync(p).size > 1000) return p;
  }
  return null;
}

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
doc.fillColor("#333").font(font).fontSize(14).text("ABC Supplies Limited — customer service order process", { align: "center" });
doc.moveDown(0.6);
doc.fillColor("#555").fontSize(11).text(
  "Full CS training walkthrough: dealer, staff Confirm & Receipt, and depot operations. Production HD screenshots for ABC Supplies Limited / ABC Station.",
  { align: "center", width: pageW },
);

for (const [file, title, body] of steps) {
  doc.addPage();
  doc.fillColor("#1A2F6B").font(fontBold).fontSize(15).text(title, { width: pageW });
  doc.moveDown(0.3);
  const imgPath = resolve(file);
  const textReserve = 78;
  const maxH = doc.page.height - doc.page.margins.top - doc.page.margins.bottom - 40 - textReserve;
  if (imgPath) {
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
