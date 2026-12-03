/**
 * Capture localhost order-process screenshots at full desktop viewport
 * using system Brave (or Playwright Chromium). No payment/receipt submits.
 *
 * Usage: node scripts/capture-order-process-desktop.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.CAPTURE_BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/presentations/screenshots");
fs.mkdirSync(OUT, { recursive: true });

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const DEALER = {
  email: "dealer@abcdealers.example",
  password: "DealerDemo2026!",
};
const STAFF = {
  email: "admin@trinityenergyltd.com",
  password: "TrinityAdmin2026!",
};

const ORDERS = {
  submitted: "cmx3lj3ui0006v5rnzf6j4kq6", // DO-DEMO-001
  pfi: "cmx3lj5ov000av5rn8haxv9cm", // DO-DEMO-002
  awaiting: "cmx3lj7b9000ev5rn08osx8kf", // DO-DEMO-003
  verification: "cmx3lj8xe000iv5rnuwhmnljf", // DO-DEMO-004
  booked: "cmx3ljakd000mv5rn1lvac86z", // DO-DEMO-005
  transit: "cmx3ljgc2000yv5rnbevi4ktn", // DO-DEMO-008
  delivered: "cmx3ljhz00012v5rnj4e7rzgp", // DO-DEMO-009
};

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.waitForTimeout(500);
  await page.screenshot({ path: file, fullPage: false });
  console.log("saved", name, page.url(), fs.statSync(file).size);
}

async function safeGoto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await dismissSplash(page);
  await page.waitForTimeout(400);
}

async function dismissSplash(page) {
  // Wait for welcome splash to clear if present
  for (let i = 0; i < 40; i++) {
    const splash = page.locator(".bl-splash, [data-signin-splash], .sign-in-splash");
    if ((await splash.count()) === 0) break;
    const visible = await splash.first().isVisible().catch(() => false);
    if (!visible) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(600);
}

async function loginDealer(page) {
  await safeGoto(page, `${BASE}/dealer/login`);
  await shot(page, "02-dealer-login.png");
  await page.fill('input[type="email"]', DEALER.email);
  await page.fill('input[type="password"]', DEALER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  // Do not match /dealer/login — require a post-auth dealer route
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function loginStaff(page) {
  await safeGoto(page, `${BASE}/intelligence/login`);
  await shot(page, "09-staff-login.png");
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function signOut(page) {
  await page.goto(`${BASE}/api/auth/signout`, { waitUntil: "domcontentloaded" }).catch(() => undefined);
  const btn = page.getByRole("button", { name: /sign out/i });
  if (await btn.count()) {
    await btn.click().catch(() => undefined);
    await page.waitForTimeout(800);
  }
  await page.context().clearCookies();
}

async function main() {
  const launchOpts = {
    headless: true,
    viewport: null,
    args: ["--window-size=1920,1080", "--force-device-scale-factor=1"],
  };
  if (fs.existsSync(BRAVE)) {
    launchOpts.executablePath = BRAVE;
  }

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    screen: { width: 1920, height: 1080 },
  });
  const page = await context.newPage();

  // 1 Cover
  await safeGoto(page, `${BASE}/access`);
  await shot(page, "01-cover.png");

  // --- Dealer ---
  await loginDealer(page);

  await safeGoto(page, `${BASE}/dealer/dashboard`);
  await shot(page, "03-dealer-dashboard.png");

  await safeGoto(page, `${BASE}/dealer/orders/new`);
  await shot(page, "04-place-order.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.submitted}`);
  await shot(page, "05-order-submitted.png");

  await safeGoto(page, `${BASE}/dealer/orders?view=payment`);
  await shot(page, "06-pfi-ready.png");

  // Pay panel: open UI only — do not submit
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.awaiting}`);
  const payBtn = page.locator("button.pay-cta__btn").first();
  if (await payBtn.count()) {
    await payBtn.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(1200);
  }
  await shot(page, "07-pay-pfi.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.verification}`);
  await shot(page, "08-payment-review-dealer.png");

  await signOut(page);

  // --- Staff ---
  await loginStaff(page);

  await safeGoto(page, `${BASE}/intelligence/retail/orders`);
  await shot(page, "10-staff-orders.png");

  await safeGoto(page, `${BASE}/intelligence/retail/orders/${ORDERS.verification}`);
  await shot(page, "11-staff-order-detail.png");

  // Payment review — view only, do not confirm
  const review = page.getByRole("link", { name: /review payment/i }).first();
  if (await review.count()) {
    await review.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(1200);
  }
  if (!/\/payment/.test(page.url())) {
    await safeGoto(
      page,
      `${BASE}/intelligence/retail/orders/${ORDERS.verification}/payment`,
    );
  }
  await shot(page, "12-staff-payment-confirm.png");

  await safeGoto(page, `${BASE}/intelligence/retail/orders/${ORDERS.booked}`);
  await shot(page, "13-staff-booked-docs.png");

  await signOut(page);

  // --- Depot mocks ---
  await safeGoto(page, `${BASE}/presentations/mocks/depot-orders-list.html`);
  await shot(page, "14-depot-orders-list.png");
  await safeGoto(page, `${BASE}/presentations/mocks/depot-order-detail.html`);
  await shot(page, "15-depot-order-detail.png");
  await safeGoto(page, `${BASE}/presentations/mocks/depot-order-release.html`);
  await shot(page, "16-depot-release.png");

  // --- Dealer completion (UI only; no stock receipt submit) ---
  await loginDealer(page);

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.transit}`);
  await shot(page, "17-dealer-in-transit.png");

  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const stockTab = page.getByRole("tab", { name: /stock receipt/i }).first();
  if (await stockTab.count()) {
    await stockTab.click().catch(() => undefined);
    await page.waitForTimeout(800);
  }
  await shot(page, "18-stock-receipt.png");

  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.delivered}`);
  await shot(page, "19-completed.png");

  await safeGoto(page, `${BASE}/access`);
  await shot(page, "20-summary.png");

  await browser.close();
  console.log("Desktop capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
