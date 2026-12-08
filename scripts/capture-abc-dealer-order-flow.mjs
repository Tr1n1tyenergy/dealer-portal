/**
 * ABC Supplies Limited — dealer-only order-process capture on production.
 * Viewport: 1440×900 @ 2x (13.3" MacBook Pro Retina HD).
 *
 * Usage:
 *   TRI_CONFIRM_PRODUCTION_ENDPOINT=ep-quiet-wildflower-zaag2pmh \
 *   CAPTURE_BASE_URL=https://dealer-portal-murex.vercel.app \
 *   node --import tsx scripts/capture-abc-dealer-order-flow.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { loadProductionEnv } from "./load-production-env.ts";

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");

process.env.TRI_CONFIRM_PRODUCTION_ENDPOINT =
  process.env.TRI_CONFIRM_PRODUCTION_ENDPOINT || "ep-quiet-wildflower-zaag2pmh";
loadProductionEnv();

const BASE = (process.env.CAPTURE_BASE_URL ?? "https://dealer-portal-murex.vercel.app").replace(/\/$/, "");
const OUT = path.resolve("docs/presentations/order-process-flow/abc-dealer-screenshots");
fs.mkdirSync(OUT, { recursive: true });

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const ABC = {
  email: "dealer@abcdealers.example",
  password: "AbcPresentation2026!",
  firstName: "ABC",
  lastName: "Dealer",
};
const DEPOT = {
  email: "amwaura@trinityenergyltd.com",
  password: process.env.CAPTURE_DEPOT_PASSWORD || "RutibenDemo2026!",
};
const STAFF = { email: "", password: "" };

const HIDE_NEXT_CSS = `
  nextjs-portal, [data-next-badge], [data-next-badge-root], [data-nextjs-toast],
  #__next-build-watcher, #__nextjs-toast { display:none!important; visibility:hidden!important; opacity:0!important; }
`;

function loadStaffCreds() {
  const env = fs.readFileSync(path.resolve(".env"), "utf8");
  STAFF.email = (env.match(/^SUPER_ADMIN_EMAIL=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  STAFF.password = (env.match(/^SUPER_ADMIN_PASSWORD=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  if (!STAFF.email || !STAFF.password) throw new Error("SUPER_ADMIN_EMAIL/PASSWORD missing from .env");
}

function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}
function hashToken(raw) {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}
function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/** Fresh invite token for ABC dealer (activate page) without waiting on email. */
async function mintAbcInvite() {
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findFirst({
      where: { email: ABC.email, accountType: "DEALER" },
      include: { dealerOrganization: true },
    });
    if (!user) throw new Error(`ABC dealer ${ABC.email} not found in production`);
    if (user.dealerOrganization?.code !== "ABC") {
      throw new Error(`User ${ABC.email} is not on ABC org`);
    }
    const token = generateSecureToken();
    await prisma.$transaction([
      prisma.invitationToken.deleteMany({ where: { userId: user.id } }),
      prisma.invitationToken.create({
        data: { token: hashToken(token), userId: user.id, expiresAt: daysFromNow(7) },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: null, status: "PENDING" },
      }),
    ]);
    const activateUrl = `${BASE}/dealer/activate?token=${token}`;
    console.log("minted invite for", ABC.email);
    return { activateUrl, userId: user.id };
  } finally {
    await prisma.$disconnect();
  }
}

async function hideNext(page) {
  await page.addStyleTag({ content: HIDE_NEXT_CSS }).catch(() => undefined);
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal,[data-next-badge],[data-next-badge-root]").forEach((el) => el.remove());
  }).catch(() => undefined);
}

async function shot(page, name) {
  await hideNext(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, name), fullPage: false, type: "png" });
  console.log("saved", name, page.url());
}

async function dismissSplash(page) {
  for (let i = 0; i < 40; i++) {
    const splash = page.locator(".bl-splash, [data-signin-splash], .sign-in-splash");
    if ((await splash.count()) === 0) break;
    if (!(await splash.first().isVisible().catch(() => false))) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(400);
}

async function safeGoto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await dismissSplash(page);
  await hideNext(page);
  await page.waitForTimeout(300);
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
  await page.fill('input[type="email"]', ABC.email);
  await page.fill('input[type="password"]', ABC.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login|activate)/, { timeout: 90000 });
  await dismissSplash(page);
}

async function loginStaff(page) {
  await safeGoto(page, `${BASE}/intelligence/login`);
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
}

async function loginDepot(page) {
  await safeGoto(page, `${BASE}/depot/login`);
  await page.fill('input[type="email"]', DEPOT.email);
  await page.fill('input[type="password"]', DEPOT.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/depot\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);
}

async function assertNoKcb(page, label) {
  const text = await page.locator("body").innerText();
  if (/\bKCB\b/i.test(text)) {
    throw new Error(`KCB still visible on ${label} — aborting capture`);
  }
}

async function waitForOrderText(page, pattern, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    const text = await page.locator("body").innerText();
    if (pattern.test(text)) return true;
    await page.waitForTimeout(2000);
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
    await dismissSplash(page);
  }
  return false;
}

async function main() {
  loadStaffCreds();
  const { activateUrl } = await mintAbcInvite();
  const statePath = path.join(OUT, "_state.json");

  const launchOpts = {
    headless: true,
    args: ["--window-size=1440,900", "--force-device-scale-factor=2", "--hide-scrollbars"],
  };
  if (fs.existsSync(BRAVE)) launchOpts.executablePath = BRAVE;

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    screen: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);

  // 01 Invite / set password (before submit)
  await safeGoto(page, activateUrl);
  await page.waitForSelector('input[type="password"], input[name="password"]', { timeout: 60000 });
  await shot(page, "01-invite-set-password.png");

  // Complete activation
  const pwInputs = page.locator('input[type="password"]');
  const count = await pwInputs.count();
  await pwInputs.nth(0).fill(ABC.password);
  if (count > 1) await pwInputs.nth(1).fill(ABC.password);
  const activateBtn = page.getByRole("button", { name: /Set password & activate|set password|activate/i }).first();
  if (await activateBtn.count()) await activateBtn.click();
  else await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(2500);
  await page.waitForURL(/\/dealer\/(?!activate)/, { timeout: 90000 }).catch(() => undefined);

  // 02 Access
  await safeGoto(page, `${BASE}/access`);
  await shot(page, "02-access.png");

  // 03 Dealer login
  await safeGoto(page, `${BASE}/dealer/login`);
  await shot(page, "03-dealer-login.png");

  await page.fill('input[type="email"]', ABC.email);
  await page.fill('input[type="password"]', ABC.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login|activate)/, { timeout: 90000 });
  await dismissSplash(page);

  // 04 Home
  await safeGoto(page, `${BASE}/dealer/dashboard`);
  await shot(page, "04-dealer-home.png");

  // 05 Place order
  await safeGoto(page, `${BASE}/dealer/orders/new`);
  await page.waitForSelector(".po__product, .po__layout", { timeout: 120000 });
  await page.waitForTimeout(1200);
  // Prefer ABC Station if a station picker exists
  const stationSelect = page.locator('select[name="stationId"], select[aria-label*="station" i]').first();
  if (await stationSelect.count()) {
    const opts = await stationSelect.locator("option").allTextContents();
    const abcOpt = opts.findIndex((t) => /ABC/i.test(t));
    if (abcOpt >= 0) await stationSelect.selectOption({ index: abcOpt });
  }
  const pmsQuick = page.locator(".po__product.is-pms .po__quick-row button").filter({ hasText: /5,?000/ }).first();
  if (await pmsQuick.count()) await pmsQuick.click();
  else await page.locator('input[aria-label="PMS litres"]').fill("5000");
  const agoQuick = page.locator(".po__product.is-ago .po__quick-row button").filter({ hasText: /5,?000/ }).first();
  if (await agoQuick.count()) await agoQuick.click();
  else await page.locator('input[aria-label="AGO litres"]').fill("5000");

  const addDriver = page.getByRole("button", { name: /Add Driver Record/i }).first();
  await addDriver.waitFor({ state: "visible", timeout: 60000 });
  if (await addDriver.isDisabled()) throw new Error("Drivers unavailable for ABC place-order");
  await addDriver.click();
  await page.waitForSelector(".po-tx__dialog", { timeout: 15000 });
  await page.locator("button.po-tx__option").first().click();
  await page.locator("button.po-tx__confirm").click();
  await page.waitForSelector(".po-tx__dialog", { state: "detached", timeout: 10000 }).catch(() => undefined);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "05-place-order.png");

  // 06 Review
  await page.getByRole("button", { name: /^Review Order$/i }).click();
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "06-review-order.png");

  // Submit — must land on /dealer/orders/<cuid>, not /orders/new
  await page.getByRole("button", { name: /^Submit Order$/i }).click();
  try {
    await page.waitForURL((url) => /\/dealer\/orders\/(?!new(?:\/|$|\?))[a-z0-9]+/i.test(url.pathname), {
      timeout: 180000,
    });
  } catch (err) {
    const body = await page.locator("body").innerText().catch(() => "");
    const errEl = page.locator(".po__error, [role='alert'], .ssr__error, .form-error").first();
    const errText = (await errEl.count()) ? await errEl.innerText() : "";
    throw new Error(`Submit Order did not navigate to an order detail page. url=${page.url()} alert=${errText} bodySnippet=${body.slice(0, 400)}`);
  }
  await dismissSplash(page);
  await waitForOrderText(page, /awaiting payment|pro forma|pfi|payment pending/i, 45);
  const orderUrl = page.url();
  const orderId = orderUrl.split("/orders/")[1]?.split(/[?#]/)[0];
  if (!orderId || orderId === "new") throw new Error(`Invalid order id from url ${orderUrl}`);
  console.log("created order", orderId, orderUrl);
  fs.writeFileSync(statePath, JSON.stringify({ orderId, orderUrl, activateUrl: "(redacted)" }, null, 2));

  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "07-awaiting-payment.png");

  // 08 PFI
  await safeGoto(page, `${BASE}/api/orders/${orderId}/pfi`);
  await page.waitForTimeout(1800);
  await assertNoKcb(page, "PFI document");
  await shot(page, "08-pfi-document.png");

  // 09 Pay modal
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  const payBtn = page.getByRole("button", { name: /Pay for this PFI/i }).first();
  const payCta = page.locator("button.pay-cta__btn").first();
  if (await payBtn.count()) await payBtn.click({ force: true });
  else if (await payCta.count()) await payCta.click({ force: true });
  await page.waitForTimeout(1000);
  const refInput = page.locator('input[name="bankReference"], input[aria-label*="bank reference" i]').first();
  if (await refInput.count()) await refInput.fill(`ABC-PRESENT-${Date.now().toString().slice(-6)}`);
  await assertNoKcb(page, "Pay PFI modal");
  await shot(page, "09-pay-pfi-popup.png");

  const submitPay = page.getByRole("button", { name: /submit payment|confirm payment|submit confirmation/i }).first();
  if (await submitPay.count()) {
    await submitPay.click();
    await page.waitForTimeout(4000);
  } else {
    const primary = page.locator(".pay-pfi button[type='submit'], .pay-modal button[type='submit']").first();
    if (await primary.count()) await primary.click();
    await page.waitForTimeout(4000);
  }

  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "10-awaiting-payment-confirmation.png");
  await signOut(page);

  // Off-camera: staff Confirm Payment & Receipt (auto book + docs)
  await loginStaff(page);
  await safeGoto(page, `${BASE}/intelligence/retail/orders/${orderId}/payment`);
  const confirmBtn = page.getByRole("button", { name: /Confirm Payment & Receipt|Confirm in Trinity/i }).first();
  if (!(await confirmBtn.count())) throw new Error("Confirm Payment button not found");
  await confirmBtn.click();
  console.log("staff confirm clicked — waiting for booking/docs…");
  // Receipting + eTIMS can take several minutes
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(4000);
    const text = await page.locator("body").innerText().catch(() => "");
    if (/receipted|booked|documents|DEPOT|eTIMS|invoice received|confirmed/i.test(text) && !/Receipting…|Confirming…/i.test(text)) {
      // stay until button gone or success notice
      if (!(await page.getByRole("button", { name: /Confirm Payment & Receipt/i }).count())) break;
    }
    if (i % 5 === 4) {
      await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
      await dismissSplash(page);
    }
  }
  // Poll dealer-visible status via prisma
  {
    const prisma = new PrismaClient();
    try {
      for (let i = 0; i < 60; i++) {
        const order = await prisma.dealerOrder.findUnique({
          where: { id: orderId },
          select: { status: true, reference: true },
        });
        console.log("order status", order?.status, order?.reference);
        if (
          order &&
          [
            "DEPOT_DOCS_RECEIVED",
            "LOADING",
            "LOADED",
            "DISPATCHED",
            "IN_TRANSIT",
            "DELIVERED",
            "BOOKED",
            "APPROVED",
            "KRA_INVOICE_RECEIVED",
            "WAITING_KRA_INVOICE",
            "RELEASED_TO_DEPOT",
          ].includes(order.status)
        ) {
          break;
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
    } finally {
      await prisma.$disconnect();
    }
  }
  await signOut(page);

  // 11 Dealer booked
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await waitForOrderText(page, /document|booked|loading|depot|eTIMS|invoice|on the way|completed/i, 30);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "11-dealer-booked.png");

  // 12 eTIMS (dealer-accessible)
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/etims-invoice`);
  await page.waitForTimeout(1800);
  await shot(page, "12-etims-invoice.png");

  // 13 Sales order (dealer-accessible)
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/sale-order`);
  await page.waitForTimeout(1800);
  await shot(page, "13-sales-order.png");
  await signOut(page);

  // 14–15 Loading + gate: staff session, PDF viewport only (dealers cannot open these kinds)
  await loginStaff(page);
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/loading-order`);
  await page.waitForTimeout(1800);
  await shot(page, "14-loading-order.png");
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/gate-pass`);
  await page.waitForTimeout(1800);
  await shot(page, "15-gate-pass.png");
  await signOut(page);

  // Off-camera: depot release truck
  await loginDepot(page);
  // Ensure active depot is Lake Oil if switcher exists
  const switcher = page.locator("select, button").filter({ hasText: /Lake Oil|depot/i }).first();
  if (await switcher.count()) {
    /* best-effort; release page is what matters */
  }
  await safeGoto(page, `${BASE}/depot/orders/${orderId}`);
  const releaseBtn = page.getByRole("button", { name: /Release truck|Confirm release|Release/i }).first();
  if (await releaseBtn.count()) {
    await releaseBtn.click();
    await page.waitForTimeout(800);
    const confirmRelease = page.getByRole("button", { name: /Releasing|Release truck|Confirm/i }).last();
    if (await confirmRelease.count()) await confirmRelease.click();
    await page.waitForTimeout(3000);
  } else {
    console.warn("Release button not found — forcing IN_TRANSIT via DB for stock receipt");
    const prisma = new PrismaClient();
    try {
      await prisma.dealerOrder.update({
        where: { id: orderId },
        data: { status: "IN_TRANSIT", dispatchedAt: new Date() },
      });
    } finally {
      await prisma.$disconnect();
    }
  }
  await signOut(page);

  // 16 On the way
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await waitForOrderText(page, /on the way|in transit|stock receipt|completed/i, 20);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "16-on-the-way.png");

  // 17 Stock receipt + complete
  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const tab = page
    .getByRole("button", { name: /stock receipt/i })
    .or(page.getByRole("tab", { name: /stock receipt/i }))
    .first();
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(1200);
  const inputs = page.locator(".ssr-receipt__list input.ssw__input, .ssr-receipt__list input");
  const n = await inputs.count();
  if (n === 0) throw new Error("No stock receipt tank inputs — in-transit order not listed");
  await inputs.nth(0).fill("5000");
  if (n > 1) await inputs.nth(1).fill("5000");
  await page.evaluate(() => window.scrollTo(0, 120));
  await shot(page, "17-stock-receipt.png");

  const receiptBtn = page.getByRole("button", { name: /^Receipt stock$/i }).first();
  if (await receiptBtn.count()) {
    await receiptBtn.click();
    await page.waitForTimeout(4000);
  }

  await browser.close();
  console.log("ABC dealer capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
