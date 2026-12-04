"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { destinationLabel, loaderFor, routeKey, rscTarget, viewHasArrived, type LoaderKind } from "@/lib/ui/loader-routes";
import { contentSignature, splashIsCovering } from "@/lib/ui/loader-content";
import { lockPageBehindLoader } from "@/lib/ui/loader-lock";
import { PageLoader, PortalLoader } from "./brand-loaders";

/**
 * Covers the page from the click until the destination view is on screen.
 * Portal orbit = full viewport over headers; page skeleton = flush under chrome.
 * Duration = real navigation time only — leave the instant arrival rules pass, never earlier.
 */
type Bridge = { start: (target?: string) => void; stop: () => void };
let bridge: Bridge | null = null;
let fetchPatched = false;

/** Last good header bottom — used when chrome briefly unmounts mid-nav. */
let lastChromeOffset = 0;

const FALLBACK_CHROME_OFFSET_PX = 68; // 4.25rem at default root

function keepLoaderChrome(el: HTMLElement) {
  return (
    el.classList.contains("bl-overlay") ||
    el.classList.contains("bl-splash") ||
    el.classList.contains("a11y-menu") ||
    el.classList.contains("sp-header") ||
    el.classList.contains("dp-topbar") ||
    el.classList.contains("tri-header") ||
    el.classList.contains("msh-head")
  );
}

function chromeBar() {
  return document.querySelector<HTMLElement>(".dp-topbar, .sp-header, .tri-header, .msh-head");
}

/**
 * Overlay must sit flush under the nav chrome only — never under a hero strip.
 * Use the bar's own height (not scrolled getBoundingClientRect().bottom), and clamp
 * so a layout thrash cannot open a gap large enough to reveal page content above.
 */
function headerOffset() {
  const bar = chromeBar();
  if (!bar) {
    return lastChromeOffset > 0 ? lastChromeOffset : FALLBACK_CHROME_OFFSET_PX;
  }
  const height = Math.round(bar.offsetHeight || bar.getBoundingClientRect().height || 0);
  if (!(height > 0)) {
    return lastChromeOffset > 0 ? lastChromeOffset : FALLBACK_CHROME_OFFSET_PX;
  }
  // Single-row ~68px; wrapped phone chrome can be taller — never hero-sized.
  const next = Math.min(Math.max(height, 48), 160);
  lastChromeOffset = next;
  return next;
}

function publishChromeOffset(px: number) {
  document.documentElement.style.setProperty("--bl-chrome-offset", `${px}px`);
}

function setCoverMode(mode: "full" | "chrome" | null) {
  if (mode) document.documentElement.setAttribute("data-bl-cover", mode);
  else document.documentElement.removeAttribute("data-bl-cover");
}

function isViewNavigation(input: RequestInfo | URL, init?: RequestInit) {
  try {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (headers.get("rsc") !== "1") return false;
    if (headers.get("next-router-prefetch") === "1") return false;
    if (headers.get("next-hmr-refresh") === "1") return false;
    const priority = (init as { priority?: string } | undefined)?.priority;
    return priority !== "low";
  } catch {
    // Never break real fetches (incl. /api/auth/session) if header parsing fails.
    return false;
  }
}

function installFetchWatch() {
  if (fetchPatched || typeof window === "undefined") return;
  fetchPatched = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    // Keep the loader kick off the fetch path — never throw, never flushSync here.
    try {
      if (isViewNavigation(input, init)) {
        const target = rscTarget(input instanceof Request ? input.url : input, window.location.href);
        const here = `${window.location.pathname}${window.location.search}`;
        // router.refresh() / same-URL RSC must not cover the page — stock receipt and other
        // in-place updates finish under their own pending UI, not the brand loader.
        if (target && routeKey(target) === routeKey(here)) {
          return original(input, init);
        }
        queueMicrotask(() => {
          try {
            bridge?.start(target);
          } catch {
            /* ignore loader errors */
          }
        });
      }
    } catch {
      /* ignore */
    }
    return original(input, init);
  };
}

function linkChangesView(anchor: HTMLAnchorElement) {
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

function address() {
  return `${window.location.pathname}${window.location.search}`;
}

export function ViewChangeLoader() {
  const [pending, setPending] = useState(false);
  const [top, setTop] = useState(0);
  const [view, setView] = useState<{ kind: LoaderKind; label: string }>({ kind: "page", label: "the page" });

  useEffect(() => {
    let showing = false;
    let from = "";
    let expected: string | null = null;
    let startSignature = "";
    let kind: LoaderKind = "page";
    let raf = 0;
    let unlock: (() => void) | null = null;
    let observer: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let paintArmed = false;

    const syncTop = () => {
      const nextTop = headerOffset();
      publishChromeOffset(nextTop);
      setTop((prev) => (prev === nextTop ? prev : nextTop));
      return nextTop;
    };

    const watchHeaderSize = () => {
      resizeObserver?.disconnect();
      const bar = chromeBar();
      if (!bar || typeof ResizeObserver === "undefined") return;
      resizeObserver = new ResizeObserver(() => {
        if (!showing || kind === "portal") return;
        syncTop();
      });
      resizeObserver.observe(bar);
    };

    const hide = () => {
      showing = false;
      from = "";
      expected = null;
      startSignature = "";
      paintArmed = false;
      kind = "page";
      window.cancelAnimationFrame(raf);
      raf = 0;
      observer?.disconnect();
      observer = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      unlock?.();
      unlock = null;
      setCoverMode(null);
      // Drop the overlay in the same turn — no fade that outlasts the destination.
      flushSync(() => setPending(false));
    };

    const shouldHide = () => {
      if (!showing) return false;
      // Welcome splash owns the post-sign-in beat; never stack the orbit/skeleton under it.
      if (splashIsCovering()) return true;

      const here = address();
      const signature = contentSignature();

      if (
        !viewHasArrived({
          from,
          expected,
          here,
          startSignature,
          signature,
        })
      ) {
        return false;
      }

      // Destination arrived — wait one paint so we never flash an empty shell.
      if (!paintArmed) {
        paintArmed = true;
        return false;
      }
      return true;
    };

    const tick = () => {
      if (!showing) return;
      if (kind === "page") syncTop();
      if (shouldHide()) {
        hide();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };

    const watchDom = () => {
      observer?.disconnect();
      observer = new MutationObserver(() => {
        if (!showing) return;
        if (kind === "page") {
          watchHeaderSize();
          syncTop();
        }
        if (shouldHide()) hide();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    };

    const show = (target?: string) => {
      // Sign-in splash covers this navigation; do not mount a second loader underneath.
      if (splashIsCovering()) return;

      window.scrollTo(0, 0);

      if (!showing) {
        from = address();
        startSignature = contentSignature();
        showing = true;
        paintArmed = false;
      }
      if (target) expected = target;

      const nextKind = target ? loaderFor(from, target) : expected ? kind : "page";
      kind = nextKind;
      const cover: "full" | "chrome" = nextKind === "portal" ? "full" : "chrome";
      setCoverMode(cover);

      const nextTop = nextKind === "portal" ? 0 : syncTop();
      flushSync(() => {
        setTop(nextTop);
        if (target) {
          setView({ kind: nextKind, label: destinationLabel(target, nextKind) });
        } else if (!expected) {
          setView({ kind: "page", label: destinationLabel(from, "page") });
        }
        setPending(true);
      });
      unlock?.();
      unlock = lockPageBehindLoader(keepLoaderChrome);
      window.requestAnimationFrame(() => {
        if (!showing) return;
        window.scrollTo(0, 0);
        if (kind === "page") syncTop();
      });
      window.cancelAnimationFrame(raf);
      if (kind === "page") watchHeaderSize();
      else {
        resizeObserver?.disconnect();
        resizeObserver = null;
      }
      watchDom();
      raf = window.requestAnimationFrame(tick);
    };

    bridge = {
      start(target) {
        if (splashIsCovering()) return;
        show(showing ? undefined : target);
        if (target && !expected) expected = target;
      },
      stop() {
        // The request finishing is not the page appearing. The frame loop decides.
      },
    };
    installFetchWatch();

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]");
      if (anchor instanceof HTMLAnchorElement && anchor.getAttribute("role") !== "menuitem" && linkChangesView(anchor)) {
        const url = new URL(anchor.href, window.location.href);
        show(`${url.pathname}${url.search}`);
        return;
      }
      const tab = target?.closest?.('[role="tab"]');
      if (!(tab instanceof HTMLElement)) return;
      if (tab.getAttribute("aria-selected") === "true" || tab.getAttribute("aria-disabled") === "true") return;
      if (tab.closest('[role="dialog"], dialog, [aria-modal="true"]')) return;
      show();
    };
    const onPop = () => {
      show(address());
    };

    const onPath = () => {
      if (!showing) return;
      if (shouldHide()) {
        hide();
        return;
      }
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(tick);
    };

    const onResize = () => {
      if (!showing || kind === "portal") return;
      syncTop();
    };

    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPath);
    window.addEventListener("resize", onResize);
    return () => {
      bridge = null;
      unlock?.();
      setCoverMode(null);
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(raf);
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPath);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Keep the page locked for the whole time React has the overlay mounted.
  useEffect(() => {
    if (!pending) return;
    return lockPageBehindLoader(keepLoaderChrome);
  }, [pending]);

  // Keep CSS offset in sync while React holds the under-header overlay.
  useEffect(() => {
    if (!pending || view.kind === "portal") return;
    publishChromeOffset(top);
  }, [pending, top, view.kind]);

  if (!pending) return null;

  const full = view.kind === "portal";

  return (
    <div
      className={full ? "bl-overlay bl-overlay--full" : "bl-overlay"}
      style={full ? undefined : { top }}
      aria-busy="true"
      onMouseDown={(event) => event.preventDefault()}
    >
      {view.kind === "portal" ? <PortalLoader label={view.label} /> : <PageLoader label={view.label} />}
    </div>
  );
}
