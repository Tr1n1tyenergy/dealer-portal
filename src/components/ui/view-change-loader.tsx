"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { destinationLabel, loaderFor, type LoaderKind } from "@/lib/ui/loader-routes";
import { lockPageBehindLoader } from "@/lib/ui/loader-lock";
import { beginNavigation, currentAddress, navigation, useNavigationSnapshot } from "@/lib/ui/navigation";
import { PageLoader, PortalLoader } from "./brand-loaders";

/**
 * Covers the page from the click until the navigation store says the destination is ready
 * (route committed, no route fallback, no critical data hold) — then leaves on the next frame.
 * Portal orbit = full viewport over headers; page skeleton = flush under chrome.
 * Event-driven only — no early timer (timers caused a post-login skeleton flash on slow RSC).
 */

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

/** Same-tab, same-origin page link that changes path or query (API files and downloads excluded). */
function linkChangesView(anchor: HTMLAnchorElement) {
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-nav-loader")) return false;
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

type Shown = { id: number; target: string | null; kind: LoaderKind; label: string };

export function ViewChangeLoader() {
  const snap = useNavigationSnapshot();
  const active = snap.phase === "pending" && !snap.splash;
  const [shown, setShown] = useState<Shown | null>(null);
  const [top, setTop] = useState(0);

  // Triggers: link clicks (capture, before Next's Link handler) and browser back/forward.
  // Programmatic pushes go through useTrackedRouter.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (anchor instanceof HTMLAnchorElement && linkChangesView(anchor)) {
        beginNavigation(anchor.href, "link");
      }
    };
    const onPop = () => {
      navigation.begin(currentAddress(), "popstate", currentAddress());
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // Show for the pending transition; once it settles, leave on the next frame.
  useLayoutEffect(() => {
    if (active) {
      if (shown && shown.id === snap.id) return;
      const target = snap.target ?? snap.from;
      const kind = loaderFor(snap.from, target);
      setShown({ id: snap.id, target, kind, label: destinationLabel(target, kind) });
      return;
    }
    if (!shown) return;
    const raf = window.requestAnimationFrame(() => {
      navigation.markDismissed(shown.id);
      setShown(null);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [active, snap.id, snap.from, snap.target, shown]);

  const shownId = shown?.id ?? null;
  const kind = shown?.kind ?? null;

  useLayoutEffect(() => {
    if (shownId === null) return;
    navigation.markActivated(shownId);
  }, [shownId]);

  // Cover mode, scroll reset and the header offset for the under-chrome skeleton.
  useLayoutEffect(() => {
    if (!kind) return;
    window.scrollTo(0, 0);
    setCoverMode(kind === "portal" ? "full" : "chrome");
    if (kind === "portal") return () => setCoverMode(null);

    const syncTop = () => {
      const next = headerOffset();
      publishChromeOffset(next);
      setTop((prev) => (prev === next ? prev : next));
    };
    syncTop();
    const bar = chromeBar();
    const resizeObserver = bar && typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncTop) : null;
    if (bar) resizeObserver?.observe(bar);
    window.addEventListener("resize", syncTop);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", syncTop);
      setCoverMode(null);
    };
  }, [kind]);

  // Keep the page behind the overlay inert for as long as it is mounted.
  useLayoutEffect(() => {
    if (!kind) return;
    return lockPageBehindLoader(keepLoaderChrome);
  }, [kind]);

  if (!shown) return null;

  const full = shown.kind === "portal";

  return (
    <div
      className={full ? "bl-overlay bl-overlay--full" : "bl-overlay"}
      style={full ? undefined : { top }}
      aria-busy="true"
      data-nav-id={shown.id}
      onMouseDown={(event) => event.preventDefault()}
    >
      {full ? <PortalLoader label={shown.label} /> : <PageLoader label={shown.label} boundary={false} />}
    </div>
  );
}
