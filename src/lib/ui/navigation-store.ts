/**
 * One source of truth for "is a view change in flight, and is the destination ready?".
 *
 * A transition is ready only when, for the current transition id:
 *   - the router committed a new route (or the redirect it was sent to),
 *   - no route-level Suspense fallback (`PageLoader`) is mounted,
 *   - no critical client data hold is outstanding.
 * Readiness is evaluated once the React commit that changed those counters has finished
 * (a microtask), so a fallback unmounting and its page mounting in the same commit never
 * look "ready" in between. There are no timers anywhere in this module.
 */
import { routeKey } from "./loader-routes";

export type NavPhase = "idle" | "pending" | "ready" | "failed" | "cancelled";
export type NavSource = "link" | "popstate" | "router";
export type CommitVia = "route" | "history";

export type NavSnapshot = Readonly<{
  /** Increments on every begin(); stale events for older ids are ignored. */
  id: number;
  phase: NavPhase;
  source: NavSource | null;
  /** Route key the transition started from. */
  from: string;
  /** Route key the transition asked for. */
  target: string | null;
  /** Route key the router actually committed (differs from target after a redirect). */
  committedKey: string | null;
  committed: boolean;
  /** Last route key the router committed, transition or not. */
  route: string | null;
  boundaries: number;
  holds: number;
  /** Sign-in splash owns the screen; the view loader stays out of the way. */
  splash: boolean;
  error: string | null;
}>;

export type NavMarks = Partial<
  Record<"begin" | "activated" | "commit" | "boundariesClear" | "holdsClear" | "ready" | "failed" | "cancelled" | "dismissed", number>
>;

export type NavRecord = {
  id: number;
  source: NavSource;
  from: string;
  target: string;
  committedKey: string | null;
  outcome: "pending" | "ready" | "failed" | "cancelled";
  marks: NavMarks;
};

export type NavigationStore = ReturnType<typeof createNavigationStore>;

type Options = {
  now?: () => number;
  /** Runs readiness evaluation after the current commit. Defaults to queueMicrotask. */
  schedule?: (fn: () => void) => void;
  /** Keep timing records (dev / opt-in diagnostics). */
  instrument?: boolean;
  log?: (record: NavRecord) => void;
};

const HISTORY_LIMIT = 50;

export function createNavigationStore(options: Options = {}) {
  const now = options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const schedule = options.schedule ?? ((fn: () => void) => queueMicrotask(fn));
  const instrument = options.instrument ?? false;

  let snap: NavSnapshot = {
    id: 0,
    phase: "idle",
    source: null,
    from: "",
    target: null,
    committedKey: null,
    committed: false,
    route: null,
    boundaries: 0,
    holds: 0,
    splash: false,
    error: null,
  };

  const listeners = new Set<() => void>();
  const holdCounts = new Map<string, number>();
  /** Targets this chain of rapid navigations already gave up on; a late commit for one is stale. */
  let superseded = new Set<string>();
  /**
   * The committed route's effects have run. A page can still hand off to another route from
   * an effect (Next's redirect boundary calls router.replace there), so readiness waits for it.
   */
  let settled = false;
  let evalQueued = false;
  let record: NavRecord | null = null;
  const history: NavRecord[] = [];

  const holdTotal = () => {
    let total = 0;
    for (const n of holdCounts.values()) total += n;
    return total;
  };

  const set = (patch: Partial<NavSnapshot>) => {
    snap = { ...snap, ...patch };
    for (const listener of [...listeners]) listener();
  };

  const mark = (name: keyof NavMarks, id = snap.id) => {
    if (!record || record.id !== id || record.marks[name] !== undefined) return;
    record.marks[name] = now();
  };

  const close = (outcome: NavRecord["outcome"]) => {
    if (!record || record.id !== snap.id) return;
    record.outcome = outcome;
    record.committedKey = snap.committedKey;
    if (outcome !== "pending") mark(outcome);
  };

  const finish = (phase: "ready" | "failed" | "cancelled", error: string | null = null) => {
    if (snap.phase !== "pending") return;
    close(phase);
    set({ phase, error });
    if (phase !== "ready" && record) options.log?.(record);
  };

  const evaluate = () => {
    evalQueued = false;
    if (snap.phase !== "pending" || !snap.committed || !settled) return;
    if (snap.boundaries > 0 || snap.holds > 0) return;
    finish("ready");
  };

  const queueEvaluate = () => {
    if (evalQueued || snap.phase !== "pending") return;
    evalQueued = true;
    schedule(evaluate);
  };

  return {
    getSnapshot: () => snap,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /**
     * A view change started. Returns its id, or null when it goes nowhere new.
     * `current` is only used before the router reported its first commit.
     */
    begin(targetHref: string, source: NavSource, current = "/"): number | null {
      const target = routeKey(targetHref);
      const here = snap.route ?? routeKey(current);

      if (snap.phase === "pending") {
        // Double click / repeated push to the same destination: same transition.
        if (target === snap.target) return snap.id;
        // Heading back to the view still on screen: nothing left to wait for.
        if (target === here && !snap.committed) {
          finish("cancelled");
          return null;
        }
        if (snap.target) superseded.add(snap.target);
        close("cancelled");
        if (record) options.log?.(record);
      } else {
        superseded = new Set();
      }

      if (target === here) return null;

      const id = snap.id + 1;
      settled = false;
      if (instrument) {
        record = { id, source, from: here, target, committedKey: null, outcome: "pending", marks: { begin: now() } };
        history.push(record);
        if (history.length > HISTORY_LIMIT) history.shift();
      } else {
        record = null;
      }
      set({
        id,
        phase: "pending",
        source,
        from: here,
        target,
        committedKey: null,
        committed: false,
        error: null,
      });
      return id;
    },

    /**
     * The router committed `href`. "route": pathname/search changed (reported from a layout
     * effect; `settle()` follows once that commit's effects ran). "history": Next wrote its
     * history entry without a route change — a server redirect back to where we started.
     */
    commit(href: string, via: CommitVia = "route") {
      const key = routeKey(href);
      if (snap.phase !== "pending") {
        if (snap.route !== key) set({ route: key });
        return;
      }
      if (via === "history") {
        // The route signal already covers this commit.
        if (snap.committed) {
          if (snap.route !== key) set({ route: key });
          return;
        }
      } else if (key === snap.from && !snap.committed) {
        // A route signal for the page we are leaving means nothing moved yet.
        return;
      }
      // A navigation we already superseded landing late is not the destination.
      if (key !== snap.target && superseded.has(key)) return;
      mark("commit");
      settled = via === "history";
      set({ route: key, committed: true, committedKey: key });
      queueEvaluate();
    },

    /** The effects of the commit reported via `commit(…, "route")` have run. */
    settle() {
      if (snap.phase !== "pending" || !snap.committed || settled) return;
      settled = true;
      queueEvaluate();
    },

    /** A route-level Suspense fallback (PageLoader) mounted. Returns its unmount. */
    boundaryMount() {
      set({ boundaries: snap.boundaries + 1 });
      let mounted = true;
      return () => {
        if (!mounted) return;
        mounted = false;
        const boundaries = Math.max(0, snap.boundaries - 1);
        set({ boundaries });
        if (boundaries === 0) {
          mark("boundariesClear");
          queueEvaluate();
        }
      };
    },

    /** Critical client data the destination needs before it is usable. Returns its release. */
    hold(name: string) {
      holdCounts.set(name, (holdCounts.get(name) ?? 0) + 1);
      set({ holds: holdTotal() });
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        const left = (holdCounts.get(name) ?? 1) - 1;
        if (left > 0) holdCounts.set(name, left);
        else holdCounts.delete(name);
        const holds = holdTotal();
        set({ holds });
        if (holds === 0) {
          mark("holdsClear");
          queueEvaluate();
        }
      };
    },

    /** The destination rendered an error boundary instead of the page. */
    fail(error?: unknown) {
      const message = error instanceof Error ? error.message : error ? String(error) : "Navigation failed";
      finish("failed", message);
    },

    cancel() {
      finish("cancelled");
    },

    setSplash(on: boolean) {
      if (snap.splash !== on) set({ splash: on });
    },

    /** The overlay for `id` is on screen (instrumentation only). */
    markActivated(id: number) {
      mark("activated", id);
    },

    /** The overlay for `id` is gone (instrumentation only). */
    markDismissed(id: number) {
      if (!record || record.id !== id) return;
      mark("dismissed", id);
      if (record.outcome === "ready") options.log?.(record);
    },

    holdNames: () => [...holdCounts.keys()],
    history: () => history.slice(),
  };
}

/** Elapsed ms between two marks of a record, or null when either is missing. */
export function span(record: NavRecord, from: keyof NavMarks, to: keyof NavMarks): number | null {
  const a = record.marks[from];
  const b = record.marks[to];
  return a === undefined || b === undefined ? null : Math.round((b - a) * 10) / 10;
}
