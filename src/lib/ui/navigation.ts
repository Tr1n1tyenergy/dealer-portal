"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { createNavigationStore, span, type NavRecord, type NavSnapshot, type NavSource } from "./navigation-store";

const DEBUG_KEY = "tri-nav-debug";

function diagnosticsOn() {
  if (typeof window === "undefined") return false;
  if (process.env.NODE_ENV !== "production") return true;
  try {
    return window.localStorage.getItem(DEBUG_KEY) === "1";
  } catch {
    return false;
  }
}

function logRecord(record: NavRecord) {
  console.debug("[tri-nav]", {
    id: record.id,
    source: record.source,
    from: record.from,
    target: record.target,
    landed: record.committedKey,
    outcome: record.outcome,
    activateMs: span(record, "begin", "activated"),
    commitMs: span(record, "begin", "commit"),
    readyMs: span(record, "begin", record.outcome === "ready" ? "ready" : record.outcome === "failed" ? "failed" : "cancelled"),
    visibleMs: span(record, "activated", "dismissed"),
  });
}

const instrument = diagnosticsOn();

/** The app-wide navigation store (client only). */
export const navigation = createNavigationStore({ instrument, log: instrument ? logRecord : undefined });

if (instrument && typeof window !== "undefined") {
  (window as unknown as { __triNav?: unknown }).__triNav = {
    snapshot: navigation.getSnapshot,
    history: navigation.history,
    holds: navigation.holdNames,
  };
}

const SERVER_SNAPSHOT = navigation.getSnapshot();

export function currentAddress() {
  return `${window.location.pathname}${window.location.search}`;
}

/** Path + query of an href relative to the current page. */
export function resolveAddress(href: string) {
  const url = new URL(href, window.location.href);
  return `${url.pathname}${url.search}`;
}

export function beginNavigation(href: string, source: NavSource) {
  if (typeof window === "undefined") return null;
  return navigation.begin(resolveAddress(href), source, currentAddress());
}

export function useNavigationSnapshot(): NavSnapshot {
  return useSyncExternalStore(navigation.subscribe, navigation.getSnapshot, () => SERVER_SNAPSHOT);
}

/**
 * Marks a Suspense fallback as "destination still streaming". Counted from layout (before
 * paint) and released in passive cleanup, which React runs before the replacing content's own
 * effects — so a page that hands off from an effect (redirect) is never mistaken for ready.
 */
export function useNavigationBoundary(active = true) {
  const release = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (active) release.current = navigation.boundaryMount();
  }, [active]);
  useEffect(
    () => () => {
      release.current?.();
      release.current = null;
    },
    [active]
  );
}

/**
 * Keep the view loader up until this destination's critical client data is in.
 * Pass `ready` true once the first load settled (success or a visible error state).
 */
export function useNavigationHold(name: string, ready: boolean) {
  useLayoutEffect(() => {
    if (ready) return;
    return navigation.hold(name);
  }, [name, ready]);
}

/** `useRouter()` whose push/replace register the view change with the loader first. */
export function useTrackedRouter() {
  const router = useRouter();
  return useMemo(
    () => ({
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => {
        beginNavigation(href, "router");
        router.push(href, options);
      },
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
        beginNavigation(href, "router");
        router.replace(href, options);
      },
    }),
    [router]
  );
}
