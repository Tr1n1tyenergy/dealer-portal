/**
 * Rutiben end-to-end order-process capture (HD, no Next badge).
 * Places a real Rutiben order for early steps; stages booked docs from
 * Odoo Rutiben records (sample KRA + sale/loading/gate) for post-booking pages.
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

const BRAVE =
  process.env.CAPTURE_BROWSER_PATH ??
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";

const RUTIBEN = {
  email: "amwaura@trinityenergyltd.com",
  password: "RutibenDemo2026!",
};
const STAFF = { email: "", password: "" };
const DEPOT = {
  email: "depot.manager@kpcnakuru.example",
  password: "DepotDemo2026!",
};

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
  await page.waitForTimeout(400);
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
  await page.fill('input[type="email"]', RUTIBEN.email);
  await page.fill('input[type="password"]', RUTIBEN.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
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

async function storePdf(key, bytes) {
  const prisma = new PrismaClient();
  try {
    await prisma.storedFile.upsert({
      where: { key },
      create: { key, data: bytes },
      update: { data: bytes },
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function attachDocs(orderId) {
  const prisma = new PrismaClient();
  const mapping = [
    ["etims-invoice", "eTIMS-KRA-S01266.pdf", "eTIMS-KRA-Rutiben-S01266.pdf"],
    ["sale-order", "Sale-order-S01266.pdf", "Sale-order-Rutiben-S01266.pdf"],
    ["loading-order", "Loading-order-S01266.pdf", "Loading-order-Rutiben-S01266.pdf"],
    ["gate-pass", "Gate-pass-S01266.pdf", "Gate-pass-Rutiben-S01266.pdf"],
  ];
  // Prefer real Odoo binaries when available (KRA is already authentic Rutiben INV/S01266).
  const realInvoice = path.join(DOCS, "oct28-42133-Invoice_INV_2026_2829.pdf");
  const realLoading = path.join(DOCS, "att-27582-Loading_Order_S00343.pdf");
  const realGate = path.join(DOCS, "att-26840-Gate_Pass_LakeO_OUT_00022.pdf");
  if (fs.existsSync(realInvoice) && fs.statSync(realInvoice).size > 10000) {
    mapping[1] = ["sale-order", "oct28-42133-Invoice_INV_2026_2829.pdf", "Sale-order-Rutiben-INV-2026-2829.pdf"];
  }
  if (fs.existsSync(realLoading) && fs.statSync(realLoading).size > 10000) {
    mapping[2] = ["loading-order", "att-27582-Loading_Order_S00343.pdf", "Loading-order-Rutiben.pdf"];
  }
  if (fs.existsSync(realGate) && fs.statSync(realGate).size > 10000) {
    mapping[3] = ["gate-pass", "att-26840-Gate_Pass_LakeO_OUT_00022.pdf", "Gate-pass-Rutiben.pdf"];
  }

  try {
    const depotUser = await prisma.user.findFirst({
      where: { email: DEPOT.email },
      select: { depotId: true },
    });
    for (const [kind, srcName, fileName] of mapping) {
      const src = path.join(DOCS, srcName);
      if (!fs.existsSync(src)) {
        console.warn("missing doc", src);
        continue;
      }
      const bytes = fs.readFileSync(src);
      const key = `order-doc/${orderId}/${kind}`;
      await storePdf(key, bytes);
      const existing = await prisma.orderDocument.findFirst({ where: { orderId, kind } });
      if (!existing) {
        await prisma.orderDocument.create({
          data: { orderId, kind, fileName, storagePath: key },
        });
      }
      console.log("attached", kind, fileName, bytes.length);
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

async function stageForRelease(orderId) {
  const prisma = new PrismaClient();
  try {
    await prisma.dealerOrder.update({
      where: { id: orderId },
      data: { status: "LOADING" },
    });
    const transports = await prisma.dealerOrderTransport.count({ where: { orderId } });
    if (transports === 0) {
      await prisma.dealerOrderTransport.create({
        data: {
          orderId,
          position: 1,
          odooDriverRecordId: 0,
          driverName: "FRANCIS MWAURA",
          driverNo: "32243192",
          truckPlate: "KCQ 128Q",
          capacityLitres: 20000,
        },
      }).catch((e) => console.warn("transport create", e.message));
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function stageForStockReceipt(orderId) {
  const prisma = new PrismaClient();
  try {
    await prisma.dealerOrder.update({
      where: { id: orderId },
      data: { status: "IN_TRANSIT", deliveredAt: new Date() },
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  loadStaffCreds();
  const statePath = path.join(OUT, "_state.json");

  const launchOpts = {
    headless: true,
    args: ["--window-size=1920,1080", "--force-device-scale-factor=2", "--hide-scrollbars"],
  };
  if (fs.existsSync(BRAVE)) launchOpts.executablePath = BRAVE;

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(90000);

  // 01 Access
  await safeGoto(page, `${BASE}/access`);
  await shot(page, "01-access.png");

  // 02 Dealer login
  await safeGoto(page, `${BASE}/dealer/login`);
  await shot(page, "02-dealer-login.png");

  await page.fill('input[type="email"]', RUTIBEN.email);
  await page.fill('input[type="password"]', RUTIBEN.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dealer\/(?!login)/, { timeout: 90000 });
  await dismissSplash(page);

  // 03 Home
  await safeGoto(page, `${BASE}/dealer/dashboard`);
  await shot(page, "03-dealer-home.png");

  // 04 Place order
  await safeGoto(page, `${BASE}/dealer/orders/new`);
  await page.waitForSelector(".po__product, .po__layout", { timeout: 120000 });
  await page.waitForTimeout(1200);
  const pmsQuick = page.locator(".po__product.is-pms .po__quick-row button").filter({ hasText: /10,?000/ }).first();
  if (await pmsQuick.count()) await pmsQuick.click();
  else await page.locator('input[aria-label="PMS litres"]').fill("7000");
  const agoQuick = page.locator(".po__product.is-ago .po__quick-row button").filter({ hasText: /5,?000|10,?000/ }).first();
  if (await agoQuick.count()) await agoQuick.click();
  else await page.locator('input[aria-label="AGO litres"]').fill("5000");

  const addDriver = page.getByRole("button", { name: /Add Driver Record/i }).first();
  await addDriver.waitFor({ state: "visible", timeout: 60000 });
  if (await addDriver.isDisabled()) throw new Error("Drivers unavailable for Rutiben place-order");
  await addDriver.click();
  await page.waitForSelector(".po-tx__dialog", { timeout: 15000 });
  await page.locator("button.po-tx__option").first().click();
  await page.locator("button.po-tx__confirm").click();
  await page.waitForSelector(".po-tx__dialog", { state: "detached", timeout: 10000 }).catch(() => undefined);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "04-place-order.png");

  // 05 Review
  await page.getByRole("button", { name: /^Review Order$/i }).click();
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "05-review-order.png");

  // Submit real order
  await page.getByRole("button", { name: /^Submit Order$/i }).click();
  await page.waitForURL(/\/dealer\/orders\/[a-z0-9]+/i, { timeout: 180000 });
  await dismissSplash(page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  // Wait for PFI / awaiting payment if sync is fast
  for (let i = 0; i < 40; i++) {
    const text = await page.locator("body").innerText();
    if (/awaiting payment|pro forma|pfi|payment pending/i.test(text)) break;
    await page.waitForTimeout(2000);
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
    await dismissSplash(page);
  }
  const orderUrl = page.url();
  const orderId = orderUrl.split("/orders/")[1]?.split(/[?#]/)[0];
  console.log("created order", orderId, orderUrl);
  fs.writeFileSync(statePath, JSON.stringify({ orderId, orderUrl }, null, 2));

  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "06-awaiting-payment.png");

  // 07 PFI
  await safeGoto(page, `${BASE}/api/orders/${orderId}/pfi`);
  await page.waitForTimeout(1500);
  await shot(page, "07-pfi-document.png");

  // 08 Pay modal
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  const payBtn = page.getByRole("button", { name: /Pay for this PFI/i }).first();
  const payCta = page.locator("button.pay-cta__btn").first();
  if (await payBtn.count()) await payBtn.click({ force: true });
  else if (await payCta.count()) await payCta.click({ force: true });
  await page.waitForTimeout(1000);
  // Fill bank reference for realism then screenshot before optional submit
  const refInput = page.locator('input[name="bankReference"], input[aria-label*="bank reference" i]').first();
  if (await refInput.count()) await refInput.fill(`RUTI-PRESENT-${Date.now().toString().slice(-6)}`);
  await shot(page, "08-pay-pfi-popup.png");

  // Submit payment confirmation (creates Odoo draft; cancelled later)
  const submitPay = page.getByRole("button", { name: /submit payment|confirm payment|submit confirmation/i }).first();
  if (await submitPay.count()) {
    await submitPay.click();
    await page.waitForTimeout(3000);
  } else {
    const primary = page.locator(".pay-pfi button[type='submit'], .pay-modal button[type='submit']").first();
    if (await primary.count()) await primary.click();
    await page.waitForTimeout(3000);
  }

  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "09-awaiting-payment-confirmation.png");
  await signOut(page);

  // 10 Staff home
  await loginStaff(page);
  await safeGoto(page, `${BASE}/intelligence/retail`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "10-staff-home.png");

  // 11 Payment review (do not confirm into live Odoo)
  await safeGoto(page, `${BASE}/intelligence/retail/orders/${orderId}/payment`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "11-staff-payment-receipt.png");
  await signOut(page);

  // Stage booked + attach real/sample docs
  await attachDocs(orderId);

  // 12 Dealer booked order page
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "12-dealer-booked.png");

  // 13 KRA invoice PDF
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/etims-invoice`);
  await page.waitForTimeout(1200);
  await shot(page, "13-kra-invoice.png");
  await signOut(page);

  // 14 Depot booked docs view
  await loginDepot(page);
  // Ensure depot can see order — update depot to KPC if Lake Oil depot manager mismatch
  const prisma = new PrismaClient();
  try {
    const depotUser = await prisma.user.findFirst({ where: { email: DEPOT.email }, select: { depotId: true } });
    if (depotUser?.depotId) {
      await prisma.dealerOrder.update({ where: { id: orderId }, data: { depotId: depotUser.depotId } });
    }
  } finally {
    await prisma.$disconnect();
  }
  await safeGoto(page, `${BASE}/depot/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "14-depot-booked-docs.png");

  // 15 Loading order
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/loading-order`);
  await page.waitForTimeout(1200);
  await shot(page, "15-loading-order.png");

  // 16 Gate pass
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/gate-pass`);
  await page.waitForTimeout(1200);
  await shot(page, "16-gate-pass.png");

  // 17 Sales order
  await safeGoto(page, `${BASE}/api/orders/${orderId}/documents/sale-order`);
  await page.waitForTimeout(1200);
  await shot(page, "17-sales-order.png");

  // 18 Release
  await stageForRelease(orderId);
  await safeGoto(page, `${BASE}/depot/orders/${orderId}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "18-depot-release.png");
  await signOut(page);

  // 19 Stock receipt
  await stageForStockReceipt(orderId);
  await loginDealer(page);
  await safeGoto(page, `${BASE}/dealer/stock-reporting/rtt`);
  const tab = page.getByRole("button", { name: /stock receipt/i }).or(page.getByRole("tab", { name: /stock receipt/i })).first();
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(1000);
  const inputs = page.locator(".ssr-receipt__list input, .ssw__table input");
  if (await inputs.count()) {
    await inputs.nth(0).fill("7000");
    if ((await inputs.count()) > 1) await inputs.nth(1).fill("5000");
  }
  await page.evaluate(() => window.scrollTo(0, 160));
  await shot(page, "19-stock-receipt.png");

  await browser.close();
  console.log("Rutiben capture complete", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
