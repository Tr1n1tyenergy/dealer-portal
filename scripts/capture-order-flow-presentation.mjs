/**
 * Capture HD desktop screenshots for the dealer → staff → depot → stock-receipt
 * order process presentation (one screenshot per Word page).
 *
 * Usage: node scripts/capture-order-flow-presentation.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.CAPTURE_BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/presentations/order-process-flow/screenshots");
fs.mkdirSync(OUT, { recursive: true });

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const DEALER = {
  email: "dealer@abcdealers.example",
  password: "DealerDemo2026!",
};
const STAFF = {
  email: process.env.SUPER_ADMIN_EMAIL ?? "admin@trinityenergyltd.com",
  password: process.env.SUPER_ADMIN_PASSWORD ?? "",
};
const DEPOT = {
  email: "depot.manager@kpcnakuru.example",
  password: "DepotDemo2026!",
};

// Seeded demo orders that already sit at the correct UI stage with documents.
const ORDERS = {
  awaitingPayment: "cmx3lj7b9000ev5rn08osx8kf", // DO-DEMO-003 AWAITING_PAYMENT + PFI
  paymentVerification: "cmx3lj8xe000iv5rnuwhmnljf", // DO-DEMO-004
  bookedDocs: "cmx3ljakd000mv5rn1lvac86z", // DO-DEMO-005 etims + depot docs
  loading: "cmx3ljdwm000uv5rn9u2m323a", // DO-DEMO-007 LOADING (release UI)
  inTransit: "cmx3ljgc2000yv5rnbevi4ktn", // DO-DEMO-008
};

const HIDE_NEXT_CSS = `
  nextjs-portal,
  [data-next-badge],
  [data-next-badge-root],
  [data-nextjs-toast],
  [data-nextjs-dialog-overlay],
  #__next-build-watcher,
  #__nextjs-toast,
  .nextjs-toast-errors-parent {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
`;

async function hideNextBadge(page) {
  await page.addStyleTag({ content: HIDE_NEXT_CSS }).catch(() => undefined);
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal, [data-next-badge], [data-next-badge-root]").forEach((el) => {
      el.remove();
    });
  }).catch(() => undefined);
}

async function shot(page, name) {
  await hideNextBadge(page);
  await page.waitForTimeout(450);
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false, type: "png" });
  console.log("saved", name, page.url());
}

async function dismissSplash(page) {
  for (let i = 0; i < 48; i++) {
    const splash = page.locator(".bl-splash, [data-signin-splash], .sign-in-splash");
    if ((await splash.count()) === 0) break;
    const visible = await splash.first().isVisible().catch(() => false);
    if (!visible) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(400);
}

async function safeGoto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await dismissSplash(page);
  await hideNextBadge(page);
  await page.waitForTimeout(350);
}

async function signOut(page) {
  await page.goto(`${BASE}/api/auth/signout`, { waitUntil: "domcontentloaded" }).catch(() => undefined);
  const btn = page.getByRole("button", { name: /sign out/i });
  if (await btn.count()) {
    await btn.click().catch(() => undefined);
    await page.waitForTimeout(700);
  }
  await page.context().clearCookies();
}

async function loginDealer(page) {
  await safeGoto(page, `${BASE}/dealer/login`);
  await page.fill('input[type="email"]', DEALER.email);
  await page.fill('input[type="password"]', DEALER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function loginStaff(page) {
  if (!STAFF.password) throw new Error("SUPER_ADMIN_PASSWORD missing");
  await safeGoto(page, `${BASE}/intelligence/login`);
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function loginDepot(page) {
  await safeGoto(page, `${BASE}/depot/login`);
  await page.fill('input[type="email"]', DEPOT.email);
  await page.fill('input[type="password"]', DEPOT.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/depot\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function fillPlaceOrder(page) {
  await safeGoto(page, `${BASE}/dealer/orders/new`);
  // Wait for form (Odoo driver load can take a while)
  await page.waitForSelector(".po__product, .po__layout", { timeout: 120000 });
  await page.waitForTimeout(1000);

  const pmsQuick = page.locator(".po__product.is-pms .po__quick-row button").filter({ hasText: /10,?000/ }).first();
  if (await pmsQuick.count()) await pmsQuick.click();
  else await page.locator('input[aria-label="PMS litres"]').fill("10000");

  const agoQuick = page.locator(".po__product.is-ago .po__quick-row button").filter({ hasText: /10,?000/ }).first();
  if (await agoQuick.count()) await agoQuick.click();
  else await page.locator('input[aria-label="AGO litres"]').fill("10000");

  // Open driver picker and select the first record
  const addDriver = page.getByRole("button", { name: /Add Driver Record/i }).first();
  await addDriver.waitFor({ state: "visible", timeout: 30000 });
  if (await addDriver.isDisabled()) {
    throw new Error("Add Driver Record is disabled — driver catalog empty or errored");
  }
  await addDriver.click();
  await page.waitForSelector(".po-tx__dialog", { timeout: 15000 });
  const firstChoice = page.locator("button.po-tx__option").first();
  await firstChoice.waitFor({ state: "visible", timeout: 15000 });
  await firstChoice.click();
  await page.waitForTimeout(250);
  const confirm = page.locator("button.po-tx__confirm");
  await confirm.click();
  await page.waitForSelector(".po-tx__dialog", { state: "detached", timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(400);
}

async function goToReview(page) {
  const reviewBtn = page.getByRole("button", { name: /^Review Order$/i }).first();
  if (await reviewBtn.count()) {
    const disabled = await reviewBtn.isDisabled().catch(() => false);
    if (!disabled) {
      await reviewBtn.click();
      await page.waitForTimeout(800);
      return true;
    }
  }
  // Force review via React state if CTA blocked (e.g. drivers still loading)
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      /review order/i.test(b.textContent || ""),
    );
    if (btn && !btn.disabled) btn.click();
  });
  await page.waitForTimeout(800);
  const onReview =
    (await page.locator(".po__review").count()) > 0 ||
    (await page.getByText("Confirm Order Details").count()) > 0;
  return onReview;
}

async function main() {
  // Load staff password from .env if not provided
  if (!STAFF.password) {
    const env = fs.readFileSync(path.resolve(".env"), "utf8");
    STAFF.password = (env.match(/^SUPER_ADMIN_PASSWORD=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
    STAFF.email = (env.match(/^SUPER_ADMIN_EMAIL=(.*)$/m)?.[1] || STAFF.email).trim().replace(/^"|"$/g, "");
  }

  const launchOpts = {
    headless: true,
    args: ["--window-size=1920,1080", "--force-device-scale-factor=2", "--hide-scrollbars"],
  };
  if (fs.existsSync(BRAVE)) launchOpts.executablePath = BRAVE;

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    screen: { width: 1920, height: 1080 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);

  // ---- 01 Access ----
  await safeGoto(page, `${BASE}/access`);
  await shot(page, "01-access.png");

  // ---- 02 Dealer login ----
  await safeGoto(page, `${BASE}/dealer/login`);
  await shot(page, "02-dealer-login.png");

  await page.fill('input[type="email"]', DEALER.email);
  await page.fill('input[type="password"]', DEALER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);

  // ---- 03 Homepage ----
  await safeGoto(page, `${BASE}/dealer/dashboard`);
  await shot(page, "03-dealer-home.png");

  // ---- 04 Place order (filled) ----
  await fillPlaceOrder(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "04-place-order.png");

  // ---- 05 Review ----
  const reviewed = await goToReview(page);
  if (!reviewed) {
    console.warn("Review step not reachable (drivers may be empty); capturing place-order as fallback visual");
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "05-review-order.png");

  // ---- 06 After submit / awaiting payment with documents ----
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.awaitingPayment}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "06-awaiting-payment.png");

  // ---- 07 View PFI ----
  // Open PFI in same tab for a clean screenshot of the document
  await safeGoto(page, `${BASE}/api/orders/${ORDERS.awaitingPayment}/pfi`);
  await page.waitForTimeout(1500);
  // If browser shows PDF plugin, screenshot viewport; otherwise try embed
  await shot(page, "07-pfi-document.png");

  // Return to order for pay modal
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.awaitingPayment}`);
  const payBtn = page.getByRole("button", { name: /Pay for this PFI/i }).first();
  const payCta = page.locator("button.pay-cta__btn").first();
  if (await payBtn.count()) await payBtn.click({ force: true });
  else if (await payCta.count()) await payCta.click({ force: true });
  await page.waitForTimeout(1200);
  await shot(page, "08-pay-pfi-popup.png");

  // ---- 09 Awaiting payment confirmation ----
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.paymentVerification}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "09-awaiting-payment-confirmation.png");

  await signOut(page);

  // ---- 10 Staff home / attention ----
  await loginStaff(page);
  await safeGoto(page, `${BASE}/intelligence/retail`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "10-staff-home.png");

  // ---- 11 Payment confirmation / receipt preview ----
  await safeGoto(page, `${BASE}/intelligence/retail/orders/${ORDERS.paymentVerification}/payment`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "11-staff-payment-receipt.png");

  await signOut(page);

  // ---- 12 Dealer booked docs (KRA / eTIMS invoice) ----
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.bookedDocs}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "12-dealer-kra-invoice.png");
  await signOut(page);

  // ---- 13 Depot view with loading order / gate pass / sale order ----
  await loginDepot(page);
  await safeGoto(page, `${BASE}/depot`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "13-depot-home.png");

  await safeGoto(page, `${BASE}/depot/orders`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "13b-depot-orders.png");

  // Booked order that carries loading-order, gate-pass, sale-order, etims-invoice
  await safeGoto(page, `${BASE}/depot/orders/${ORDERS.bookedDocs}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "13c-depot-booked-docs.png");

  // ---- 14 Depot order detail + release ----
  await safeGoto(page, `${BASE}/depot/orders/${ORDERS.loading}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "14-depot-order-release.png");
  await signOut(page);

  // ---- 15 Stock receipt ----
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const stockTab = page.getByRole("tab", { name: /stock receipt/i }).first();
  if (await stockTab.count()) {
    await stockTab.click().catch(() => undefined);
    await page.waitForTimeout(900);
  } else {
    const link = page.getByRole("link", { name: /stock receipt/i }).first();
    if (await link.count()) await link.click().catch(() => undefined);
    await page.waitForTimeout(900);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "15-stock-receipt.png");

  // Also capture in-transit order context for completion narrative
  await safeGoto(page, `${BASE}/dealer/orders/${ORDERS.inTransit}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "15b-dealer-on-the-way.png");

  await browser.close();
  console.log("Capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
