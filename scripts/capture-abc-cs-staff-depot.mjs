/**
 * Capture staff + depot screens for the ABC Customer Service presentation.
 * Reuses existing dealer screenshots; only grabs internal/depot stages.
 *
 * DO-026 (PAYMENT_VERIFICATION) → staff payment review
 * DO-024 (Lake Oil) → depot order docs + release UI (status staged briefly)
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
const OUT = path.resolve("docs/presentations/order-process-flow/abc-cs-screenshots");
fs.mkdirSync(OUT, { recursive: true });

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const STAFF = { email: "", password: "" };
const DEPOT = {
  email: "amwaura@trinityenergyltd.com",
  password: process.env.CAPTURE_DEPOT_PASSWORD || "RutibenDemo2026!",
};

const PAYMENT_ORDER = "DO-2026-000026";
const DEPOT_ORDER = "DO-2026-000024";

const HIDE_NEXT_CSS = `
  nextjs-portal, [data-next-badge], [data-next-badge-root], [data-nextjs-toast],
  #__next-build-watcher, #__nextjs-toast { display:none!important; visibility:hidden!important; opacity:0!important; }
`;

function loadStaffCreds() {
  const env = fs.readFileSync(path.resolve(".env"), "utf8");
  STAFF.email = (env.match(/^SUPER_ADMIN_EMAIL=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  STAFF.password = (env.match(/^SUPER_ADMIN_PASSWORD=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  if (!STAFF.email || !STAFF.password) throw new Error("SUPER_ADMIN missing from .env");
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

async function main() {
  loadStaffCreds();
  const prisma = new PrismaClient();
  const payOrder = await prisma.dealerOrder.findFirst({ where: { reference: PAYMENT_ORDER } });
  const depotOrder = await prisma.dealerOrder.findFirst({ where: { reference: DEPOT_ORDER } });
  if (!payOrder || !depotOrder) throw new Error("Missing ABC orders for CS capture");

  const priorDepotStatus = depotOrder.status;
  const priorDeliveredAt = depotOrder.deliveredAt;
  await prisma.dealerOrder.update({
    where: { id: depotOrder.id },
    data: { status: "LOADING", deliveredAt: null, depotId: depotOrder.depotId },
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

  // Staff login
  await safeGoto(page, `${BASE}/intelligence/login`);
  await shot(page, "11-staff-login.png");
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);

  await safeGoto(page, `${BASE}/intelligence/retail`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "12-staff-home.png");

  await safeGoto(page, `${BASE}/intelligence/retail/orders/${payOrder.id}/payment`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "13-staff-payment-confirm.png");
  await signOut(page);

  // Depot login + order + release UI
  await safeGoto(page, `${BASE}/depot/login`);
  await shot(page, "18-depot-login.png");
  await page.fill('input[type="email"]', DEPOT.email);
  await page.fill('input[type="password"]', DEPOT.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/depot\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);

  await safeGoto(page, `${BASE}/depot/orders/${depotOrder.id}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "19-depot-order-docs.png");

  // Open release modal if available for release-stage shot
  const releaseBtn = page.getByRole("button", { name: /Release truck|Confirm release|Release/i }).first();
  if (await releaseBtn.count()) {
    await releaseBtn.click();
    await page.waitForTimeout(900);
    await shot(page, "20-depot-release.png");
    // close modal without confirming if cancel exists
    const cancel = page.getByRole("button", { name: /^Cancel$/i }).first();
    if (await cancel.count()) await cancel.click().catch(() => undefined);
  } else {
    await shot(page, "20-depot-release.png");
  }

  await browser.close();

  // Restore depot order status
  const prisma2 = new PrismaClient();
  await prisma2.dealerOrder.update({
    where: { id: depotOrder.id },
    data: { status: priorDepotStatus, deliveredAt: priorDeliveredAt },
  });
  await prisma2.$disconnect();
  console.log("restored", DEPOT_ORDER, priorDepotStatus);
  console.log("CS staff/depot capture complete →", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
