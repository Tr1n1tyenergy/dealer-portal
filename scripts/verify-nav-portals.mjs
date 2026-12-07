#!/usr/bin/env node
/**
 * Read-only navigation pass over the Staff, Dealer and Depot portals: sign in (splash), then
 * click through header links, record when the loader appears and leaves, and check that at the
 * moment it leaves the destination is rendered (URL landed, no route skeleton, content present).
 *
 *   PORTAL_URL=https://dealer-portal-murex.vercel.app DEALER_EMAIL=… DEALER_PASSWORD=… \
 *     DEPOT_EMAIL=… DEPOT_PASSWORD=… node scripts/verify-nav-portals.mjs
 * Staff credentials come from SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD in .env. A portal
 * without credentials is reported as failed, not skipped.
 * Never opens staff order detail pages (they can resume bookings).
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.PORTAL_URL ?? "https://dealer-portal-murex.vercel.app").replace(/\/$/, "");
const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
const fromEnv = (key) => (env.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1] || "").trim().replace(/^"|"$/g, "");

const ACCOUNTS = {
  dealer: { login: "/dealer/login", email: process.env.DEALER_EMAIL ?? "", password: process.env.DEALER_PASSWORD ?? "" },
  staff: { login: "/intelligence/login", email: fromEnv("SUPER_ADMIN_EMAIL"), password: fromEnv("SUPER_ADMIN_PASSWORD") },
  depot: { login: "/depot/login", email: process.env.DEPOT_EMAIL ?? "", password: process.env.DEPOT_PASSWORD ?? "" },
};

const ROUTES = {
  dealer: ["/dealer/orders", "/dealer/stock-reporting", "/dealer/support", "/dealer/messaging", "/dealer/dashboard"],
  staff: [
    "/intelligence/retail",
    "/intelligence/retail/orders",
    "/intelligence/retail/analytics",
    "/intelligence/retail/stock-reporting",
    "/intelligence/retail/messaging",
    "/intelligence/retail/support",
    "/intelligence/retail/users",
    "/intelligence/retail/settings",
    "/intelligence/dashboard",
  ],
  depot: ["/depot/orders", "/depot/support", "/depot/messaging", "/depot/dashboard"],
};

const DETAIL = {
  dealer: { list: "/dealer/orders", link: 'a[href^="/dealer/orders/"]:not([href$="/new"])' },
  depot: { list: "/depot/orders", link: 'a[href^="/depot/orders/"]' },
};

function recorder() {
  try {
    localStorage.setItem("tri-nav-debug", "1");
  } catch {}
  const lab = (window.__lab = { events: [] });
  let overlay = false;
  let splash = false;
  const skeletonOutsideOverlay = () =>
    Array.from(document.querySelectorAll(".bl-page")).some((el) => !el.closest(".bl-overlay"));
  const snapshot = () => ({
    path: location.pathname + location.search,
    skeleton: skeletonOutsideOverlay(),
    error: Boolean(document.querySelector("[data-route-error]")),
    text: (document.querySelector(".sp-main, .dp-content, main")?.textContent || "").trim().length,
  });
  const scan = () => {
    const t = performance.now();
    const o = Boolean(document.querySelector(".bl-overlay"));
    if (o !== overlay) {
      overlay = o;
      lab.events.push({ type: o ? "overlay-on" : "overlay-off", t, ...(o ? {} : snapshot()) });
    }
    const s = Boolean(document.querySelector(".bl-splash"));
    if (s !== splash) {
      splash = s;
      lab.events.push({ type: s ? "splash-on" : "splash-off", t, ...(s ? {} : snapshot()) });
    }
  };
  new MutationObserver(scan).observe(document, { subtree: true, childList: true });
  addEventListener("click", () => lab.events.push({ type: "click", t: performance.now() }), true);
  addEventListener("popstate", () => lab.events.push({ type: "popstate", t: performance.now() }), true);
}

const results = [];
const round = (n) => (n == null ? null : Math.round(n));
const keyOf = (href) => new URL(href, BASE).pathname.replace(/\/$/, "") || "/";

function report(row) {
  results.push(row);
  console.log(`${row.ok ? "PASS" : "FAIL"} ${row.portal} ${row.case}`, JSON.stringify(row));
}

async function waitSettled(page, kind, timeout = 120_000) {
  await page.waitForFunction(
    (k) => {
      const ev = window.__lab.events;
      const on = ev.findIndex((e) => e.type === `${k}-on`);
      return on >= 0 && ev.slice(on).some((e) => e.type === `${k}-off`) && !document.querySelector(`.bl-${k === "overlay" ? "overlay" : "splash"}`);
    },
    kind,
    { timeout, polling: 50 }
  );
}

async function measure(page, portal, name, act, expectPath, kind = "overlay") {
  await page.evaluate(() => (window.__lab.events = []));
  try {
    await act();
    await waitSettled(page, kind);
  } catch (err) {
    report({ portal, case: name, ok: false, error: String(err.message || err).slice(0, 200) });
    return;
  }
  const events = await page.evaluate(() => window.__lab.events);
  const record = await page.evaluate(() => {
    const list = window.__triNav?.history?.() ?? [];
    return list[list.length - 1] ?? null;
  });
  const start = events.find((e) => e.type === "click" || e.type === "popstate");
  const on = events.find((e) => e.type === `${kind}-on`);
  const offs = events.filter((e) => e.type === `${kind}-off`);
  const off = offs[offs.length - 1];
  const landed = off ? keyOf(off.path) : null;
  const ok =
    Boolean(on && off) &&
    !off.skeleton &&
    !off.error &&
    off.text > 0 &&
    offs.length === 1 &&
    (!expectPath || landed === keyOf(expectPath));
  report({
    portal,
    case: name,
    ok,
    activateMs: round(start && on ? on.t - start.t : null),
    visibleUntilMs: round(start && off ? off.t - start.t : null),
    landed,
    skeletonAtDismiss: off?.skeleton ?? null,
    contentChars: off?.text ?? null,
    flicker: offs.length > 1,
    store: record
      ? {
          outcome: record.outcome,
          commitMs: round(record.marks.commit != null ? record.marks.commit - record.marks.begin : null),
          readyMs: round(record.marks.ready != null ? record.marks.ready - record.marks.begin : null),
        }
      : null,
  });
}

async function signIn(page, portal) {
  const acct = ACCOUNTS[portal];
  if (!acct.email || !acct.password) {
    report({ portal, case: "sign in", ok: false, error: "missing credentials" });
    return false;
  }
  await page.goto(`${BASE}${acct.login}`, { waitUntil: "load" });
  await page.fill('input[type="email"]', acct.email);
  await page.fill('input[type="password"]', acct.password);
  await measure(page, portal, "sign in (welcome splash)", () => page.getByRole("button", { name: /sign in/i }).click(), null, "splash");
  return results[results.length - 1].ok;
}

async function clickHref(page, href) {
  const link = page.locator(`a[href="${href}"]:visible`).first();
  await link.click();
}

async function main() {
  const browser = await chromium.launch();
  for (const portal of ["dealer", "staff", "depot"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(recorder);
    const page = await context.newPage();
    page.on("pageerror", (err) => console.log(`  [${portal}] pageerror:`, err.message));
    if (!(await signIn(page, portal))) {
      await context.close();
      continue;
    }
    for (const href of ROUTES[portal]) {
      if (keyOf(page.url()) === keyOf(href)) continue;
      const visible = await page.locator(`a[href="${href}"]:visible`).count();
      if (!visible) {
        report({ portal, case: `click ${href}`, ok: true, skipped: "no visible link from current page" });
        continue;
      }
      await measure(page, portal, `click ${href}`, () => clickHref(page, href), href);
    }
    if (DETAIL[portal]) {
      const { list, link } = DETAIL[portal];
      if (keyOf(page.url()) !== keyOf(list) && (await page.locator(`a[href="${list}"]:visible`).count())) {
        await measure(page, portal, `click ${list}`, () => clickHref(page, list), list);
      }
      const first = page.locator(`${link}:visible`).first();
      if (await first.count()) {
        const href = await first.getAttribute("href");
        await measure(page, portal, `open detail ${href}`, () => first.click(), href);
        await measure(page, portal, "browser back", () => page.goBack(), list);
        await measure(page, portal, "browser forward", () => page.goForward(), href);
      }
    }
    await context.close();
  }
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} portal checks passed`);
  console.log(JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
