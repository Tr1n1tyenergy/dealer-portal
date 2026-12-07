"use client";

import { Suspense, useEffect, useLayoutEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { beginNavigation, currentAddress, navigation } from "@/lib/ui/navigation";

type HistoryWrite = typeof window.history.pushState;
type AppRouter = ReturnType<typeof useRouter>;

let historyWatched = false;
const trackedRouters = new WeakSet<object>();

/** Next writes its own history entry (state tagged `__NA`) in the commit that shows a new route. */
function isRouterEntry(data: unknown) {
  return Boolean(data && typeof data === "object" && "__NA" in data);
}

/**
 * Same-URL commits (a server redirect back to the page you started on) never change
 * usePathname, but the router still records the entry — report that as a commit too.
 */
function watchRouterHistory() {
  if (historyWatched) return;
  historyWatched = true;
  const wrap = (write: HistoryWrite): HistoryWrite =>
    function (this: History, data, unused, url) {
      write.call(this, data, unused, url);
      // Written during React's commit; report after it so no store update lands mid-commit.
      if (isRouterEntry(data)) queueMicrotask(() => navigation.commit(currentAddress(), "history"));
    };
  window.history.pushState = wrap(window.history.pushState);
  window.history.replaceState = wrap(window.history.replaceState);
}

/**
 * The app router instance is shared by every useRouter() caller, including Next's own
 * redirect boundary (a page calling redirect() commits first, then replaces from an effect).
 * Registering push/replace here makes those hand-offs part of the same view change.
 */
function trackRouter(router: AppRouter) {
  if (trackedRouters.has(router)) return;
  trackedRouters.add(router);
  const push = router.push;
  const replace = router.replace;
  router.push = (href, options) => {
    beginNavigation(href, "router");
    push(href, options);
  };
  router.replace = (href, options) => {
    beginNavigation(href, "router");
    replace(href, options);
  };
}

function RouteCommitReporter() {
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search?.toString() ?? "";
  useLayoutEffect(() => {
    navigation.commit(query ? `${pathname}?${query}` : pathname, "route");
  }, [pathname, query]);
  // Passive effects run children-first, so by now the destination's own effects have run.
  useEffect(() => {
    navigation.settle();
  }, [pathname, query]);
  return null;
}

/** Tells the navigation store every time the router commits a route. Mount once, after the page tree. */
export function RouteCommitSignal() {
  const router = useRouter();
  useLayoutEffect(() => {
    trackRouter(router);
  }, [router]);
  useEffect(() => {
    watchRouterHistory();
  }, []);
  return (
    <Suspense fallback={null}>
      <RouteCommitReporter />
    </Suspense>
  );
}
