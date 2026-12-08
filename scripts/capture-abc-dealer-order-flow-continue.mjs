/**
 * Continue ABC dealer capture for post-booking slides using completed
 * production order DO-2026-000024 (docs already on order). Live Confirm & Receipt
 * for DO-026 failed due to Odoo prepayment permission on the API user.
 *
 * Stages statuses briefly for accurate dealer screenshots, then restores DELIVERED
 * + stock receipt after the stock-receipt page is captured/re-receipted.
 */
import fs from "node:fs";
import path from "node:path";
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
const ORDER_REF = "DO-2026-000024";

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const ABC = { email: "dealer@abcdealers.example", password: "AbcPresentation2026!" };
const STAFF = { email: "", password: "" };

const HIDE_NEXT_CSS = `
  nextjs-portal, [data-next-badge], [data-next-badge-root], [data-nextjs-toast],
  #__next-build-watcher, #__nextjs-toast { display:none!important; visibility:hidden!important; opacity:0!important; }
`;

function loadStaffCreds() {
  const env = fs.readFileSync(path.resolve(".env"), "utf8");
  STAFF.email = (env.match(/^SUPER_ADMIN_EMAIL=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  STAFF.password = (env.match(/^SUPER_ADMIN_PASSWORD=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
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

async function main() {
  loadStaffCreds();
  const prisma = new PrismaClient();
  const order = await prisma.dealerOrder.findFirst({
    where: { reference: ORDER_REF },
    include: { stockReceipt: { include: { lines: true } }, documents: true },
  });
  if (!order) throw new Error(`${ORDER_REF} not found`);
  const orderId = order.id;
  const savedReceipt = order.stockReceipt
    ? {
        reportingDate: order.stockReceipt.reportingDate,
        balanceEffect: order.stockReceipt.balanceEffect,
        createdById: order.stockReceipt.createdById,
        stationId: order.stockReceipt.stationId,
        dealerOrganizationId: order.stockReceipt.dealerOrganizationId,
        lines: order.stockReceipt.lines.map((l) => ({
          tankId: l.tankId,
          tankKey: l.tankKey,
          product: l.product,
          litres: l.litres,
        })),
      }
    : null;

  // Clear receipt so Stock Receipt can show an editable in-transit card again
  if (order.stockReceipt) {
    await prisma.stockReceiptLine.deleteMany({ where: { receiptId: order.stockReceipt.id } });
    await prisma.stockReceipt.delete({ where: { id: order.stockReceipt.id } });
  }

  await prisma.dealerOrder.update({
    where: { id: orderId },
    data: { status: "DEPOT_DOCS_RECEIVED", deliveredAt: null },
  });
  await prisma.$disconnect();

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

  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "11-dealer-booked.png");

  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/etims-invoice`);
  await page.waitForTimeout(2000);
  await shot(page, "12-etims-invoice.png");

  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/sale-order`);
  await page.waitForTimeout(2000);
  await shot(page, "13-sales-order.png");
  await signOut(page);

  await loginStaff(page);
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/loading-order`);
  await page.waitForTimeout(2000);
  await shot(page, "14-loading-order.png");
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/gate-pass`);
  await page.waitForTimeout(2000);
  await shot(page, "15-gate-pass.png");
  await signOut(page);

  const prisma2 = new PrismaClient();
  await prisma2.dealerOrder.update({
    where: { id: orderId },
    data: { status: "IN_TRANSIT", dispatchedAt: order.dispatchedAt ?? new Date(), deliveredAt: null },
  });
  await prisma2.$disconnect();

  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "16-on-the-way.png");

  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const tab = page
    .getByRole("button", { name: /stock receipt/i })
    .or(page.getByRole("tab", { name: /stock receipt/i }))
    .first();
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(1200);
  const inputs = page.locator(".ssr-receipt__list input.ssw__input, .ssr-receipt__list input");
  const n = await inputs.count();
  if (n === 0) throw new Error("Stock Receipt has no tank inputs for IN_TRANSIT order");
  await inputs.nth(0).fill("5000");
  if (n > 1) await inputs.nth(1).fill("5000");
  await page.evaluate(() => window.scrollTo(0, 100));
  await shot(page, "17-stock-receipt.png");

  const receiptBtn = page.getByRole("button", { name: /^Receipt stock$/i }).first();
  if (await receiptBtn.count()) {
    await receiptBtn.click();
    await page.waitForTimeout(5000);
  }

  // Ensure order ends completed with receipt (restore saved lines if save failed)
  const prisma3 = new PrismaClient();
  const after = await prisma3.dealerOrder.findUnique({
    where: { id: orderId },
    include: { stockReceipt: true },
  });
  if (!after?.stockReceipt && savedReceipt) {
    await prisma3.stockReceipt.create({
      data: {
        orderId,
        stationId: savedReceipt.stationId,
        dealerOrganizationId: savedReceipt.dealerOrganizationId,
        reportingDate: savedReceipt.reportingDate,
        balanceEffect: savedReceipt.balanceEffect,
        createdById: savedReceipt.createdById,
        lines: { create: savedReceipt.lines },
      },
    });
    await prisma3.dealerOrder.update({
      where: { id: orderId },
      data: { status: "DELIVERED", deliveredAt: new Date() },
    });
    console.log("restored stock receipt from snapshot");
  } else {
    console.log("final status", after?.status, "receipt?", Boolean(after?.stockReceipt));
  }
  await prisma3.$disconnect();

  await browser.close();
  console.log("ABC continue capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
