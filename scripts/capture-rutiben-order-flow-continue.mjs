/**
 * Continue Rutiben capture from an existing live order (DO-2026-000023).
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.CAPTURE_BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/presentations/order-process-flow/rutiben-screenshots");
const DOCS = path.resolve("docs/presentations/order-process-flow/rutiben-docs");
fs.mkdirSync(OUT, { recursive: true });

const ORDER_ID = process.env.RUTIBEN_ORDER_ID || "cmx6epvl100gzv5wk5h7or3lc";

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const RUTIBEN = { email: "amwaura@trinityenergyltd.com", password: "RutibenDemo2026!" };
const DEPOT = { email: "depot.manager@kpcnakuru.example", password: "DepotDemo2026!" };
const STAFF = { email: "", password: "" };

const HIDE = `nextjs-portal,[data-next-badge],[data-next-badge-root],[data-nextjs-toast]{display:none!important;visibility:hidden!important;}`;

function loadStaff() {
  const env = fs.readFileSync(".env", "utf8");
  STAFF.email = (env.match(/^SUPER_ADMIN_EMAIL=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
  STAFF.password = (env.match(/^SUPER_ADMIN_PASSWORD=(.*)$/m)?.[1] || "").trim().replace(/^"|"$/g, "");
}

async function hide(page) {
  await page.addStyleTag({ content: HIDE }).catch(() => undefined);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal,[data-next-badge]").forEach((e) => e.remove())).catch(() => undefined);
}
async function shot(page, name) {
  await hide(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
  console.log("saved", name, page.url());
}
async function splash(page) {
  for (let i = 0; i < 40; i++) {
    const s = page.locator(".bl-splash,[data-signin-splash]");
    if ((await s.count()) === 0) break;
    if (!(await s.first().isVisible().catch(() => false))) break;
    await page.waitForTimeout(250);
  }
}
async function goto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await splash(page);
  await hide(page);
}
async function signOut(page) {
  await page.goto(`${BASE}/api/auth/signout`, { waitUntil: "domcontentloaded" }).catch(() => undefined);
  const btn = page.getByRole("button", { name: /sign out/i });
  if (await btn.count()) await btn.click().catch(() => undefined);
  await page.waitForTimeout(600);
  await page.context().clearCookies();
}

async function storePdf(key, bytes) {
  const prisma = new PrismaClient();
  try {
    await prisma.storedFile.upsert({ where: { key }, create: { key, data: bytes }, update: { data: bytes } });
  } finally {
    await prisma.$disconnect();
  }
}

async function attachDocs(orderId) {
  const prisma = new PrismaClient();
  const mapping = [
    ["etims-invoice", "eTIMS-KRA-S01266.pdf", "eTIMS-KRA-Rutiben-S01266.pdf"],
    ["sale-order", "oct28-42133-Invoice_INV_2026_2829.pdf", "Sale-order-Rutiben-INV-2026-2829.pdf"],
    ["loading-order", "att-27582-Loading_Order_S00343.pdf", "Loading-order-Rutiben.pdf"],
    ["gate-pass", "att-26840-Gate_Pass_LakeO_OUT_00022.pdf", "Gate-pass-Rutiben.pdf"],
  ];
  // fallbacks to generated
  for (const row of mapping) {
    if (!fs.existsSync(path.join(DOCS, row[1]))) {
      if (row[0] === "sale-order") row[1] = "Sale-order-S01266.pdf";
      if (row[0] === "loading-order") row[1] = "Loading-order-S01266.pdf";
      if (row[0] === "gate-pass") row[1] = "Gate-pass-S01266.pdf";
    }
  }
  try {
    const depotUser = await prisma.user.findFirst({ where: { email: DEPOT.email }, select: { depotId: true } });
    for (const [kind, srcName, fileName] of mapping) {
      const src = path.join(DOCS, srcName);
      if (!fs.existsSync(src)) {
        console.warn("missing", src);
        continue;
      }
      const bytes = fs.readFileSync(src);
      const key = `order-doc/${orderId}/${kind}`;
      await storePdf(key, bytes);
      const existing = await prisma.orderDocument.findFirst({ where: { orderId, kind } });
      if (!existing) await prisma.orderDocument.create({ data: { orderId, kind, fileName, storagePath: key } });
      console.log("attached", kind, bytes.length);
    }
    await prisma.dealerOrder.update({
      where: { id: orderId },
      data: {
        status: "DEPOT_DOCS_RECEIVED",
        depotId: depotUser?.depotId ?? undefined,
        etimsInvoiceNumber: "40510",
        etimsReceiptNumber: "37817",
        odooInvoiceNumber: "INV/2026/2829",
        fulfillmentError: null,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  loadStaff();
  const launchOpts = { headless: true, args: ["--window-size=1920,1080", "--force-device-scale-factor=2"] };
  if (fs.existsSync(BRAVE)) launchOpts.executablePath = BRAVE;
  const browser = await chromium.launch(launchOpts);
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 })).newPage();

  // Login Rutiben
  await goto(page, `${BASE}/dealer/login`);
  await page.fill('input[type="email"]', RUTIBEN.email);
  await page.fill('input[type="password"]', RUTIBEN.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await splash(page);

  // Recapture early dealer pages that are already good is optional; refresh 03 and critical mid steps
  await goto(page, `${BASE}/dealer/dashboard`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "03-dealer-home.png");

  await goto(page, `${BASE}/dealer/orders/${ORDER_ID}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "06-awaiting-payment.png");

  await goto(page, `${BASE}/api/orders/${ORDER_ID}/pfi`);
  await page.waitForTimeout(1500);
  await shot(page, "07-pfi-document.png");

  await goto(page, `${BASE}/dealer/orders/${ORDER_ID}`);
  const payBtn = page.getByRole("button", { name: /Pay for this PFI/i }).first();
  if (await payBtn.count()) await payBtn.click({ force: true });
  else await page.locator("button.pay-cta__btn").first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(1000);
  const ref = page.locator('input[name="bankReference"]').first();
  if (await ref.count()) await ref.fill(`RUTI-${Date.now().toString().slice(-8)}`);
  await shot(page, "08-pay-pfi-popup.png");

  // Submit payment confirmation
  const submit = page.locator("button[type='submit']").filter({ hasText: /submit|confirm/i }).first();
  if (await submit.count()) await submit.click();
  else await page.getByRole("button", { name: /submit/i }).last().click().catch(() => undefined);
  await page.waitForTimeout(4000);

  await goto(page, `${BASE}/dealer/orders/${ORDER_ID}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "09-awaiting-payment-confirmation.png");
  await signOut(page);

  // Staff
  await goto(page, `${BASE}/intelligence/login`);
  await page.fill('input[type="email"]', STAFF.email);
  await page.fill('input[type="password"]', STAFF.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/intelligence\/(?!login)/, { timeout: 90000 });
  await splash(page);
  await goto(page, `${BASE}/intelligence/retail`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "10-staff-home.png");
  await goto(page, `${BASE}/intelligence/retail/orders/${ORDER_ID}/payment`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "11-staff-payment-receipt.png");
  await signOut(page);

  // Attach booked docs (sample KRA from Odoo Rutiben + operational docs)
  await attachDocs(ORDER_ID);

  await goto(page, `${BASE}/dealer/login`);
  await page.fill('input[type="email"]', RUTIBEN.email);
  await page.fill('input[type="password"]', RUTIBEN.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await splash(page);
  await goto(page, `${BASE}/dealer/orders/${ORDER_ID}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "12-dealer-booked.png");

  await goto(page, `${BASE}/api/orders/${ORDER_ID}/documents/etims-invoice`);
  await page.waitForTimeout(1200);
  await shot(page, "13-kra-invoice.png");
  await signOut(page);

  await goto(page, `${BASE}/depot/login`);
  await page.fill('input[type="email"]', DEPOT.email);
  await page.fill('input[type="password"]', DEPOT.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/depot\/(?!login)/, { timeout: 90000 });
  await splash(page);
  await goto(page, `${BASE}/depot/orders/${ORDER_ID}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "14-depot-booked-docs.png");

  await goto(page, `${BASE}/api/orders/${ORDER_ID}/documents/loading-order`);
  await page.waitForTimeout(1200);
  await shot(page, "15-loading-order.png");
  await goto(page, `${BASE}/api/orders/${ORDER_ID}/documents/gate-pass`);
  await page.waitForTimeout(1200);
  await shot(page, "16-gate-pass.png");
  await goto(page, `${BASE}/api/orders/${ORDER_ID}/documents/sale-order`);
  await page.waitForTimeout(1200);
  await shot(page, "17-sales-order.png");

  // Release stage
  const prisma = new PrismaClient();
  try {
    await prisma.dealerOrder.update({ where: { id: ORDER_ID }, data: { status: "LOADING" } });
    const n = await prisma.dealerOrderTransport.count({ where: { orderId: ORDER_ID } });
    if (n === 0) {
      await prisma.dealerOrderTransport.create({
        data: {
          orderId: ORDER_ID,
          position: 1,
          odooDriverRecordId: 0,
          driverName: "FRANCIS MWAURA",
          driverNo: "32243192",
          truckPlate: "KCQ 128Q",
          capacityLitres: 20000,
        },
      }).catch(() => undefined);
    }
  } finally {
    await prisma.$disconnect();
  }
  await goto(page, `${BASE}/depot/orders/${ORDER_ID}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "18-depot-release.png");
  await signOut(page);

  // Stock receipt
  const p2 = new PrismaClient();
  try {
    await p2.dealerOrder.update({ where: { id: ORDER_ID }, data: { status: "IN_TRANSIT", deliveredAt: new Date() } });
  } finally {
    await p2.$disconnect();
  }
  await goto(page, `${BASE}/dealer/login`);
  await page.fill('input[type="email"]', RUTIBEN.email);
  await page.fill('input[type="password"]', RUTIBEN.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await splash(page);
  await goto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const tab = page.getByRole("button", { name: /stock receipt/i }).or(page.getByRole("tab", { name: /stock receipt/i })).first();
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(1000);
  const inputs = page.locator(".ssr-receipt__list input, .ssw__table input");
  if (await inputs.count()) {
    await inputs.nth(0).fill("10000");
    if ((await inputs.count()) > 1) await inputs.nth(1).fill("10000");
  }
  await page.evaluate(() => window.scrollTo(0, 160));
  await shot(page, "19-stock-receipt.png");

  await browser.close();
  console.log("continue capture done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
