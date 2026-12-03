/**
 * Capture localhost screenshots for the order-process PDF.
 * Usage: node scripts/capture-order-process.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.CAPTURE_BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/presentations/screenshots");
fs.mkdirSync(OUT, { recursive: true });

const DEALER = {
  email: "dealer@abcdealers.example",
  password: "DealerDemo2026!",
};
const STAFF = {
  email: "admin@trinityenergyltd.com",
  password: "TrinityAdmin2026!",
};

const ORDERS = {
  submitted: "cmx3lj3ui0006v5rnzf6j4kq6", // DO-DEMO-001 SUBMITTED
  pfi: "cmx3lj5ov000av5rn8haxv9cm", // DO-DEMO-002 PFI_ISSUED
  awaiting: "cmx3lj7b9000ev5rn08osx8kf", // DO-DEMO-003 AWAITING_PAYMENT
  verification: "cmx3lj8xe000iv5rnuwhmnljf", // DO-DEMO-004
  confirmed: "cmx3ljakd000mv5rn1lvac86z", // DO-DEMO-005
  transit: "cmx3ljgc2000yv5rnbevi4ktn", // DO-DEMO-008
  delivered: "cmx3ljhz00012v5rnj4e7rzgp", // DO-DEMO-009
};

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.waitForTimeout(600);
  await page.screenshot({ path: file, fullPage: false });
  console.log("saved", name);
}

async function loginDealer(page) {
  await page.goto(`${BASE}/dealer/login`, { waitUntil: "networkidle" });
  await shot(page, "02-dealer-login.png");
  await page.fill('input[type="email"]', DEALER.email);
  await page.fill('input[type="password"]', DEALER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\//, { timeout: 45000 });
}

async function loginStaff(page) {
  await page.goto(`${BASE}/intelligence/login`, { waitUntil: "networkidle" });
  await shot(page, "09-staff-login.png");
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\//, { timeout: 45000 });
}

async function safeGoto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(900);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  // Cover / summary placeholders rendered later in PDF if missing;
  // also capture a branded access page as cover backdrop.
  await safeGoto(page, `${BASE}/access`);
  await shot(page, "01-cover.png");

  // --- Dealer path ---
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/dashboard`);
  await shot(page, "03-dealer-dashboard.png");

  await safeGoto(page, `${BASE}/dealer/orders/new`);
  await shot(page, "04-place-order.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.submitted}`);
  await shot(page, "05-order-submitted.png");

  await safeGoto(page, `${BASE}/dealer/orders?view=payment`);
  await shot(page, "06-pfi-ready.png");

  // Open pay modal if possible from awaiting payment order
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.awaiting}`);
  const payBtn = page.getByRole("button", { name: /pay for this pfi|pay pfi|pay/i }).first();
  if (await payBtn.count()) {
    await payBtn.click().catch(() => undefined);
    await page.waitForTimeout(800);
  }
  await shot(page, "07-pay-pfi.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.verification}`);
  await shot(page, "08-payment-review-dealer.png");

  // Sign out dealer
  await page.goto(`${BASE}/api/auth/signout`, { waitUntil: "domcontentloaded" }).catch(() => undefined);
  await context.clearCookies();

  // --- Staff path ---
  const staffPage = await context.newPage();
  await loginStaff(staffPage);
  await safeGoto(staffPage, `${BASE}/intelligence/retail/orders`);
  await shot(staffPage, "10-staff-orders.png");

  await safeGoto(staffPage, `${BASE}/intelligence/retail/orders/${ORDERS.verification}`);
  await shot(staffPage, "11-staff-order-detail.png");

  // Payment review page if linked
  const review = staffPage.getByRole("link", { name: /review payment|payment/i }).first();
  if (await review.count()) {
    await review.click().catch(() => undefined);
    await staffPage.waitForTimeout(1200);
  } else {
    await safeGoto(staffPage, `${BASE}/intelligence/retail/orders/${ORDERS.verification}`);
  }
  await shot(staffPage, "12-staff-payment-confirm.png");

  await safeGoto(staffPage, `${BASE}/intelligence/retail/orders/${ORDERS.confirmed}`);
  await shot(staffPage, "13-staff-booked-docs.png");

  await context.clearCookies();

  // --- Depot mocks ---
  await safeGoto(page, `${BASE}/presentations/mocks/depot-orders-list.html`);
  await shot(page, "14-depot-orders-list.png");
  await safeGoto(page, `${BASE}/presentations/mocks/depot-order-detail.html`);
  await shot(page, "15-depot-order-detail.png");
  await safeGoto(page, `${BASE}/presentations/mocks/depot-order-release.html`);
  await shot(page, "16-depot-release.png");

  // --- Dealer completion ---
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.transit}`);
  await shot(page, "17-dealer-in-transit.png");

  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const stockTab = page.getByRole("tab", { name: /stock receipt/i }).or(page.getByText(/stock receipt/i)).first();
  if (await stockTab.count()) {
    await stockTab.click().catch(() => undefined);
    await page.waitForTimeout(700);
  }
  await shot(page, "18-stock-receipt.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.delivered}`);
  await shot(page, "19-completed.png");

  await safeGoto(page, `${BASE}/access`);
  await shot(page, "20-summary.png");

  await browser.close();
  console.log("Capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
