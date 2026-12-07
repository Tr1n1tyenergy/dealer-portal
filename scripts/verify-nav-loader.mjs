#!/usr/bin/env node
/**
 * Drives /dev/nav-lab in Chromium and checks that the view loader:
 *   - appears on the click,
 *   - is never removed before the destination content is in the DOM,
 *   - leaves within about one frame of that content arriving (no fixed minimum),
 *   - survives failures, redirects, rapid clicks, back/forward, offline and slow networks.
 *
 * Run against a production build:  TRI_NAV_LAB=1 npx next start -p 3100
 *   NAV_LAB_URL=http://localhost:3100 node scripts/verify-nav-loader.mjs [--quick]
 */
import { chromium } from "playwright";

const BASE = process.env.NAV_LAB_URL ?? "http://localhost:3100";
const QUICK = process.argv.includes("--quick");
const DELAYS = QUICK ? [0, 200, 500, 2000] : [0, 200, 500, 2000, 10000, 30000, 60000];
/** The overlay may outlive the content by one rAF (paint scheduling); anything beyond this is a delay bug. */
const MAX_COVER_AFTER_READY_MS = 50;

function recorder() {
  try {
    localStorage.setItem("tri-nav-debug", "1");
  } catch {}
  const lab = (window.__lab = { events: [] });
  let overlay = false;
  let ready = null;
  let error = false;
  const scan = () => {
    const t = performance.now();
    const o = Boolean(document.querySelector(".bl-overlay"));
    if (o !== overlay) {
      overlay = o;
      lab.events.push({ type: o ? "overlay-on" : "overlay-off", t });
    }
    const r = document.querySelector("[data-nav-ready]")?.getAttribute("data-nav-ready") ?? null;
    if (r !== ready) {
      ready = r;
      if (r) lab.events.push({ type: "ready", key: r, t });
    }
    const e = Boolean(document.querySelector("[data-route-error]"));
    if (e !== error) {
      error = e;
      if (e) lab.events.push({ type: "error", t });
    }
  };
  new MutationObserver(scan).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-nav-ready", "class"],
  });
  addEventListener("click", () => lab.events.push({ type: "click", t: performance.now() }), true);
  addEventListener("popstate", () => lab.events.push({ type: "popstate", t: performance.now() }), true);
}

const results = [];
const round = (n) => (n == null ? null : Math.round(n * 10) / 10);

async function home(page) {
  await page.goto(`${BASE}/dev/nav-lab`, { waitUntil: "load" });
  await page.waitForSelector('[data-nav-ready="home"]');
  await page.evaluate(() => (window.__lab.events = []));
}

async function settle(page, predicate, arg, timeout) {
  await page.waitForFunction(predicate, arg, { timeout, polling: 50 });
}

async function lastRecord(page) {
  return page.evaluate(() => {
    const list = window.__triNav?.history?.() ?? [];
    return list[list.length - 1] ?? null;
  });
}

function summarize(name, events, readyKey, record, extra = {}) {
  const start = events.find((e) => e.type === "click" || e.type === "popstate");
  const on = events.find((e) => e.type === "overlay-on");
  const offs = events.filter((e) => e.type === "overlay-off");
  const off = offs[offs.length - 1];
  const target = readyKey
    ? events.find((e) => e.type === "ready" && e.key === readyKey)
    : events.find((e) => e.type === "error");
  const premature = Boolean(off && target && off.t < target.t);
  const flicker = offs.length > 1;
  const cover = off && target ? off.t - target.t : null;
  const ok =
    Boolean(start && on && off && target) &&
    !premature &&
    !flicker &&
    cover !== null &&
    cover <= MAX_COVER_AFTER_READY_MS &&
    (extra.ok ?? true);
  const row = {
    case: name,
    ok,
    activateMs: round(on && start ? on.t - start.t : null),
    contentMs: round(target && start ? target.t - start.t : null),
    dismissMs: round(off && start ? off.t - start.t : null),
    coveredAfterContentMs: round(cover),
    premature,
    flicker,
    store: record
      ? {
          outcome: record.outcome,
          landed: record.committedKey,
          commitMs: round(record.marks.commit != null ? record.marks.commit - record.marks.begin : null),
          readyMs: round(
            (record.marks.ready ?? record.marks.failed ?? record.marks.cancelled) != null
              ? (record.marks.ready ?? record.marks.failed ?? record.marks.cancelled) - record.marks.begin
              : null
          ),
        }
      : null,
    ...extra.info,
  };
  results.push(row);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`, JSON.stringify(row));
  return row;
}

async function linkCase(page, name, testId, readyKey, timeout) {
  await home(page);
  await page.click(`[data-testid="${testId}"]`);
  await settle(
    page,
    (key) =>
      window.__lab.events.some((e) => e.type === "ready" && e.key === key) && !document.querySelector(".bl-overlay"),
    readyKey,
    timeout
  );
  const events = await page.evaluate(() => window.__lab.events);
  return summarize(name, events, readyKey, await lastRecord(page), { info: { url: new URL(page.url()).pathname } });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  await context.addInitScript(recorder);
  const page = await context.newPage();
  page.on("pageerror", (err) => console.log("  pageerror:", err.message));

  for (const ms of DELAYS) {
    await linkCase(page, `delay ${ms}ms`, `nav-slow-${ms}`, `slow-${ms}`, ms + 30_000);
  }

  await linkCase(page, "client data hold 2000ms", "nav-hold-2000", "hold-2000", 30_000);

  // Render failure → error boundary replaces the overlay.
  await home(page);
  await page.click('[data-testid="nav-fail"]');
  await settle(page, () => window.__lab.events.some((e) => e.type === "error") && !document.querySelector(".bl-overlay"), null, 30_000);
  {
    const events = await page.evaluate(() => window.__lab.events);
    const record = await lastRecord(page);
    summarize("render failure", events, null, record, { ok: record?.outcome === "failed" });
  }

  // Server redirect to another route.
  {
    const row = await linkCase(page, "server redirect", "nav-redirect", "slow-500", 30_000);
    if (!row.url.endsWith("/slow/500")) row.ok = false;
  }

  // Server redirect back to where we started (URL never changes).
  await home(page);
  await page.click('[data-testid="nav-bounce"]');
  await settle(
    page,
    () => {
      const ev = window.__lab.events;
      const on = ev.findIndex((e) => e.type === "overlay-on");
      return on >= 0 && ev.slice(on).some((e) => e.type === "overlay-off");
    },
    null,
    30_000
  );
  {
    const events = await page.evaluate(() => window.__lab.events);
    summarize("redirect back to origin", events, "home", await lastRecord(page));
  }

  // Rapid clicks: a slow target superseded by a faster one.
  await home(page);
  await page.click('[data-testid="nav-slow-2000"]');
  await page.waitForTimeout(150);
  await page.click('[data-testid="nav-slow-500"]');
  await settle(
    page,
    () => window.__lab.events.some((e) => e.type === "ready" && e.key === "slow-500") && !document.querySelector(".bl-overlay"),
    null,
    30_000
  );
  {
    const events = await page.evaluate(() => window.__lab.events);
    const stale = events.some((e) => e.type === "ready" && e.key === "slow-2000");
    const row = summarize("rapid supersede (2000 → 500)", events, "slow-500", await lastRecord(page), {
      ok: !stale,
      info: { staleContentShown: stale, url: new URL(page.url()).pathname },
    });
    row.note = "timings measured from the first click";
  }

  // Double click on one link: one transition.
  await home(page);
  const before = await page.evaluate(() => window.__triNav?.history?.().length ?? 0);
  await page.dblclick('[data-testid="nav-slow-500"]');
  await settle(
    page,
    () => window.__lab.events.some((e) => e.type === "ready" && e.key === "slow-500") && !document.querySelector(".bl-overlay"),
    null,
    30_000
  );
  {
    const after = await page.evaluate(() => window.__triNav?.history?.().length ?? 0);
    const events = await page.evaluate(() => window.__lab.events);
    summarize("double click", events, "slow-500", await lastRecord(page), {
      ok: after - before === 1,
      info: { transitions: after - before },
    });
  }

  // Back and forward.
  await page.evaluate(() => (window.__lab.events = []));
  await page.goBack();
  await settle(
    page,
    () => window.__lab.events.some((e) => e.type === "ready" && e.key === "home") && !document.querySelector(".bl-overlay"),
    null,
    30_000
  );
  summarize("browser back", await page.evaluate(() => window.__lab.events), "home", await lastRecord(page));

  await page.evaluate(() => (window.__lab.events = []));
  await page.goForward();
  await settle(
    page,
    () => window.__lab.events.some((e) => e.type === "ready" && e.key === "slow-500") && !document.querySelector(".bl-overlay"),
    null,
    30_000
  );
  summarize("browser forward", await page.evaluate(() => window.__lab.events), "slow-500", await lastRecord(page));

  // Slow network (throttled 3G-like).
  await home(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: (500 * 1024) / 8,
    uploadThroughput: (500 * 1024) / 8,
  });
  await page.click('[data-testid="nav-slow-500"]');
  await settle(
    page,
    () => window.__lab.events.some((e) => e.type === "ready" && e.key === "slow-500") && !document.querySelector(".bl-overlay"),
    null,
    60_000
  );
  summarize("slow network (400ms RTT, 500kbps)", await page.evaluate(() => window.__lab.events), "slow-500", await lastRecord(page));
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // Offline: Next falls back to a document navigation, which the browser cannot load.
  await home(page);
  await context.setOffline(true);
  const docNav = page.waitForEvent("framenavigated", { timeout: 30_000 }).catch(() => null);
  await page.click('[data-testid="nav-slow-200"]');
  const nav = await docNav;
  await page.waitForTimeout(500);
  const offlineState = await page
    .evaluate(() => ({ overlay: Boolean(document.querySelector(".bl-overlay")), href: location.href }))
    .catch(() => ({ overlay: false, href: "unreachable" }));
  const offlineRow = {
    case: "offline",
    ok: !offlineState.overlay,
    documentNavigation: Boolean(nav),
    url: nav ? nav.url() : offlineState.href,
    overlayLeftOnScreen: offlineState.overlay,
  };
  results.push(offlineRow);
  console.log(`${offlineRow.ok ? "PASS" : "FAIL"} offline`, JSON.stringify(offlineRow));
  await context.setOffline(false);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} cases passed`);
  console.log(JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
