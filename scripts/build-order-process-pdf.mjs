/**
 * Build docs/presentations/trinity-order-process.pdf from captured screenshots.
 */
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const root = path.resolve("docs/presentations");
const shots = path.join(root, "screenshots");
const out = path.join(root, "trinity-order-process.pdf");

const slides = [
  {
    file: "01-cover.png",
    title: "Trinity Retail Intelligence",
    subtitle: "End-to-end fuel order lifecycle",
    caption:
      "Dealer places an order and pays the PFI. Staff confirm payment (receipted in Odoo), book the order and generate documents. The depot loads and releases the truck. The dealer receipts stock and the order completes.",
  },
  {
    file: "02-dealer-login.png",
    title: "1. Dealer login",
    caption:
      "Dealers sign in through the Dealer Portal. Authentication is portal-scoped: dealer accounts cannot use Internal or Depot login.",
  },
  {
    file: "03-dealer-dashboard.png",
    title: "2. Dealer dashboard",
    caption:
      "The dashboard is the dealer hub for outstanding PFIs, recent orders and quick actions such as Place an Order and Pay for this PFI.",
  },
  {
    file: "04-place-order.png",
    title: "3. Place a fuel order",
    caption:
      "The dealer selects station, products and volumes, then submits. The portal creates the order and begins quotation sync with Odoo where configured.",
  },
  {
    file: "05-order-submitted.png",
    title: "4. Order tracking after submit",
    caption:
      "Order detail shows live progress: submitted → quotation & PFI → payment → booking → loading → completed.",
  },
  {
    file: "06-pfi-ready.png",
    title: "5. PFI ready / Needs payment",
    caption:
      "When the Pro Forma Invoice is issued, the order appears under Needs Payment. The dealer can open the PFI and proceed to pay.",
  },
  {
    file: "07-pay-pfi.png",
    title: "6. Pay for this PFI",
    caption:
      "The dealer submits payment confirmation (reference, amount, method). Sales is notified that a payment is waiting for review.",
  },
  {
    file: "08-payment-review-dealer.png",
    title: "7. Payment under review",
    caption:
      "Until staff confirm the payment, the dealer sees verification in progress on the order tracker and payment history.",
  },
  {
    file: "09-staff-login.png",
    title: "8. Staff login",
    caption:
      "Internal users sign in through Trinity Internal Access to manage retail orders, payments and booking.",
  },
  {
    file: "10-staff-orders.png",
    title: "9. Staff orders list",
    caption:
      "Staff see every dealer order with stage filters (payment, booking, depot, deliveries) and can open any order for action.",
  },
  {
    file: "11-staff-order-detail.png",
    title: "10. Staff order detail",
    caption:
      "Detail shows commercial status, tracker, documents and the next staff action—commonly Review payment when a submission is waiting.",
  },
  {
    file: "12-staff-payment-confirm.png",
    title: "11. Confirm payment (Odoo receipt)",
    caption:
      "Payment Review confirms the dealer payment. When Odoo payments are live, confirmation posts the customer receipt in Odoo; the portal then only records what Odoo accepted.",
  },
  {
    file: "13-staff-booked-docs.png",
    title: "12. Booked order & documents",
    caption:
      "After payment clears, booking creates the operational documents (eTIMS invoice, sale order, loading order, gate pass) available to the right portals.",
  },
  {
    file: "14-depot-orders-list.png",
    title: "13. Depot orders (mock)",
    caption:
      "Depot managers see only orders for their depot. Queues cover documents received, loading, ready to release and on the way.",
  },
  {
    file: "15-depot-order-detail.png",
    title: "14. Depot order detail (mock)",
    caption:
      "Individual order view shows station, volumes, transport and depot documents required before release.",
  },
  {
    file: "16-depot-release.png",
    title: "15. Release truck (mock)",
    caption:
      "Once loaded, the depot releases the truck. Status advances to On the way so the dealer can track inbound delivery.",
  },
  {
    file: "17-dealer-in-transit.png",
    title: "16. Dealer — on the way",
    caption:
      "Back on the dealer portal, the order shows as in transit / deliveries in progress with updated tracking.",
  },
  {
    file: "18-stock-receipt.png",
    title: "17. Stock receipt",
    caption:
      "When the truck arrives, the dealer records Stock Receipt on the RTT / stock-reporting flow, confirming volumes into station tanks.",
  },
  {
    file: "19-completed.png",
    title: "18. Order completed",
    caption:
      "After stock receipt, the order marks Completed / Delivered. The commercial and operational journey is closed.",
  },
  {
    file: "20-summary.png",
    title: "Flow summary",
    caption:
      "Dealer order → PFI & pay → Staff confirm (Odoo receipt) & book → Depot load & release → Dealer stock receipt → Completed.",
  },
];

function ensurePlaceholder(file, label) {
  const target = path.join(shots, file);
  if (fs.existsSync(target) && fs.statSync(target).size > 1000) return target;
  // Create a simple SVG placeholder rendered later as missing notice
  return null;
}

fs.mkdirSync(shots, { recursive: true });

const doc = new PDFDocument({
  size: "A4",
  layout: "landscape",
  margins: { top: 36, bottom: 36, left: 40, right: 40 },
});
doc.pipe(fs.createWriteStream(out));

const pageW = doc.page.width;
const pageH = doc.page.height;
const contentW = pageW - 80;

for (const [index, slide] of slides.entries()) {
  if (index > 0) doc.addPage();

  // Header bar
  doc.rect(0, 0, pageW, 56).fill("#0A235B");
  doc.fillColor("#FFCC00").fontSize(9).font("Helvetica-Bold").text("TRINITY RETAIL INTELLIGENCE", 40, 16, {
    width: contentW,
  });
  doc.fillColor("#FFFFFF").fontSize(16).text(slide.title, 40, 30, { width: contentW - 80 });
  doc.fillColor("#94A3B8").fontSize(9).text(`${index + 1} / ${slides.length}`, pageW - 90, 34);

  const imgPath = path.join(shots, slide.file);
  const hasImg = fs.existsSync(imgPath) && fs.statSync(imgPath).size > 500;
  const imgTop = 72;
  const imgMaxH = pageH - 150;

  if (hasImg) {
    try {
      doc.image(imgPath, 40, imgTop, {
        fit: [contentW, imgMaxH],
        align: "center",
        valign: "top",
      });
    } catch {
      doc.fillColor("#64748B").fontSize(12).text(`[Screenshot unavailable: ${slide.file}]`, 40, imgTop + 40);
    }
  } else {
    doc.roundedRect(40, imgTop, contentW, Math.min(320, imgMaxH), 12).fill("#EEF2F7");
    doc.fillColor("#3551A5").fontSize(14).font("Helvetica-Bold").text(slide.subtitle || slide.title, 60, imgTop + 40, {
      width: contentW - 40,
    });
    doc.fillColor("#64748B").fontSize(11).font("Helvetica").text(slide.caption, 60, imgTop + 70, {
      width: contentW - 40,
      lineGap: 3,
    });
  }

  // Caption footer
  const capTop = pageH - 70;
  doc.rect(0, capTop - 10, pageW, 80).fill("#F8FAFC");
  doc.fillColor("#0A235B").fontSize(10).font("Helvetica-Bold").text("What happens here", 40, capTop);
  doc.fillColor("#334155").fontSize(10).font("Helvetica").text(slide.caption, 40, capTop + 14, {
    width: contentW,
    lineGap: 2,
  });
}

doc.end();
console.log(`Wrote ${out}`);
