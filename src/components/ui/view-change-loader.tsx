"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { destinationLabel, loaderFor, routeKey, rscTarget, viewHasArrived, type LoaderKind } from "@/lib/ui/loader-routes";
import { contentSignature, contentRoot, splashIsCovering } from "@/lib/ui/loader-content";
import { lockPageBehindLoader } from "@/lib/ui/loader-lock";
import { PageLoader, PortalLoader } from "./brand-loaders";

/**
 * Covers the page from the click until the destination view is on screen.
 * Leaves the instant the URL has moved and the route skeleton is gone — never longer.
 * Always sits flush under the portal header; never covers or collapses the chrome.
 */
type Bridge = { start: (target?: string) => void; stop: () => void };
let bridge: Bridge | null = null;
let fetchPatched = false;

/** Last good header bottom — used when chrome briefly unmounts mid-nav. */
let lastChromeOffset = 0;

const FALLBACK_CHROME_OFFSET_PX = 68; // 4.25rem at default root
const MAX_WAIT_MS = 8_000;

function keepLoaderChrome(el: HTMLElement) {
  return (
    el.classList.contains("bl-overlay") ||
    el.classList.contains("bl-splash") ||
    el.classList.contains("a11y-menu") ||
    el.classList.contains("sp-header") ||
    el.classList.contains("dp-topbar")
  );
}

function chromeBar() {
  return document.querySelector<HTMLElement>(".dp-topbar, .sp-header");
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

function isViewNavigation(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (headers.get("rsc") !== "1") return false;
  if (headers.get("next-router-prefetch") === "1") return false;
  if (headers.get("next-hmr-refresh") === "1") return false;
  const priority = (init as { priority?: string } | undefined)?.priority;
  return priority !== "low";
}

function installFetchWatch() {
  if (fetchPatched || typeof window === "undefined") return;
  fetchPatched = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    if (!isViewNavigation(input, init)) return original(input, init);
    bridge?.start(rscTarget(input instanceof Request ? input.url : input, window.location.href));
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

/** True once the URL has left the start page and the destination content is showing. */
function destinationIsLive(from: string, startSignature: string) {
  const here = routeKey(address());
  if (here === routeKey(from)) return false;
  const signature = contentSignature();
  if (signature === "loading") return false;
  // Login/access and other pages without a portal shell.
  if (!signature || !startSignature) return true;
  // Soft nav can update the URL a frame before React swaps the view.
  return signature !== startSignature;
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
    let startedAt = 0;
    let frames = 0;
    let paintedBeforeWatch = false;
    let raf = 0;
    let unlock: (() => void) | null = null;
    let observer: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;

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
        if (!showing) return;
        syncTop();
      });
      resizeObserver.observe(bar);
    };

    const hide = () => {
      showing = false;
      from = "";
      expected = null;
      startSignature = "";
      frames = 0;
      paintedBeforeWatch = false;
      window.cancelAnimationFrame(raf);
      raf = 0;
      observer?.disconnect();
      observer = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      unlock?.();
      unlock = null;
      // Drop the overlay in the same turn — no fade that outlasts the destination.
      flushSync(() => setPending(false));
    };

    const shouldHide = () => {
      if (!showing) return false;
      // Welcome splash owns the post-sign-in beat; never stack the orbit/skeleton under it.
      if (splashIsCovering()) return true;
      if (performance.now() - startedAt > MAX_WAIT_MS) return true;

      const here = address();
      const signature = contentSignature();

      if (!expected) {
        if (
          viewHasArrived({
            from,
            expected: null,
            here,
            startSignature,
            signature,
          })
        ) {
          return true;
        }
        if (frames > 2 && signature !== "loading" && signature !== startSignature) return true;
        if (frames > 2 && signature !== "loading" && !startSignature) return true;
        return false;
      }

      if (
        viewHasArrived({
          from,
          expected,
          here,
          startSignature,
          signature,
        })
      ) {
        return true;
      }

      if (destinationIsLive(from, startSignature)) return true;

      if (
        paintedBeforeWatch &&
        signature !== "loading" &&
        routeKey(here) === routeKey(expected) &&
        frames > 1
      ) {
        return true;
      }

      // Expected URL is live and the portal shell has real content (not a skeleton).
      if (
        routeKey(here) === routeKey(expected) &&
        signature !== "loading" &&
        Boolean(contentRoot()) &&
        frames > 0
      ) {
        // If the fingerprint still matches the start page, the old view may still be mounted —
        // destinationIsLive already covers the swap. When start was a login/access empty shell,
        // any non-loading signature on the expected URL is enough.
        if (!startSignature || signature !== startSignature) return true;
      }

      return false;
    };

    const tick = () => {
      if (!showing) return;
      frames += 1;
      syncTop();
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
        // Header may remount during soft nav — reattach size watch + resync offset.
        watchHeaderSize();
        syncTop();
        if (shouldHide()) hide();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    };

    const show = (target?: string) => {
      // Sign-in splash covers this navigation; do not mount a second loader underneath.
      if (splashIsCovering()) return;

      // Pin to top before measuring — sticky chrome + overflow:hidden otherwise leaves a
      // squeezed hero strip above the overlay (nav scrolled away, overlay top still ~68px).
      window.scrollTo(0, 0);

      if (!showing) {
        from = address();
        startSignature = contentSignature();
        startedAt = performance.now();
        showing = true;
        frames = 0;
      }
      if (target) expected = target;
      const nextTop = syncTop();
      flushSync(() => {
        setTop(nextTop);
        if (target) {
          const kind = loaderFor(from, target);
          setView({ kind, label: destinationLabel(target, kind) });
        } else if (!expected) {
          setView({ kind: "page", label: destinationLabel(from, "page") });
        }
        setPending(true);
      });
      unlock?.();
      unlock = lockPageBehindLoader(keepLoaderChrome);
      // Re-measure after lock/fixed-chrome styles apply.
      window.requestAnimationFrame(() => {
        if (!showing) return;
        window.scrollTo(0, 0);
        syncTop();
      });
      window.cancelAnimationFrame(raf);
      watchHeaderSize();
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
      paintedBeforeWatch = true;
      show(address());
    };

    // URL can change without a click we saw (router.push). Re-check every navigation.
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
      if (!showing) return;
      syncTop();
    };

    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPath);
    window.addEventListener("resize", onResize);
    return () => {
      bridge = null;
      unlock?.();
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

  // Keep CSS offset in sync while React holds the overlay.
  useEffect(() => {
    if (!pending) return;
    publishChromeOffset(top);
  }, [pending, top]);

  if (!pending) return null;

  return (
    <div
      className="bl-overlay"
      style={{ top }}
      aria-busy="true"
      onMouseDown={(event) => event.preventDefault()}
    >
      {view.kind === "portal" ? <PortalLoader label={view.label} /> : <PageLoader label={view.label} />}
    </div>
  );
}
