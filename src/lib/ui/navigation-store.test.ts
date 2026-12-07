import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createNavigationStore, span } from "./navigation-store";

/** Store whose post-commit evaluation runs only when the test flushes it. */
function setup() {
  const queue: Array<() => void> = [];
  let clock = 0;
  const store = createNavigationStore({
    schedule: (fn) => queue.push(fn),
    now: () => clock,
    instrument: true,
  });
  const flush = () => {
    while (queue.length) queue.shift()!();
  };
  const tick = (ms: number) => {
    clock += ms;
  };
  store.commit("/dealer", "route");
  return { store, flush, tick };
}

describe("navigation store", () => {
  it("is ready only after commit with no fallback and no holds", () => {
    const { store, flush } = setup();
    const id = store.begin("/dealer/orders", "link");
    assert.equal(id, 1);
    assert.equal(store.getSnapshot().phase, "pending");

    flush();
    assert.equal(store.getSnapshot().phase, "pending", "nothing committed yet");

    const unmount = store.boundaryMount();
    store.commit("/dealer/orders", "route");
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "pending", "loading.tsx still on screen");

    unmount();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
  });

  it("does not report ready between a fallback unmount and a hold registering in the same commit", () => {
    const { store, flush } = setup();
    store.begin("/intelligence/retail/messaging", "link");
    const unmount = store.boundaryMount();
    store.commit("/intelligence/retail/messaging", "route");
    store.settle();
    flush();

    // One React commit: fallback goes, page mounts and holds its first fetch.
    unmount();
    const release = store.hold("messaging:conversations");
    flush();
    assert.equal(store.getSnapshot().phase, "pending");

    release();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
  });

  it("supersedes a rapid earlier navigation and ignores its late commit", () => {
    const { store, flush } = setup();
    const first = store.begin("/dealer/orders", "link");
    const second = store.begin("/dealer/support", "link");
    assert.equal(first, 1);
    assert.equal(second, 2);

    store.commit("/dealer/orders", "route");
    flush();
    assert.equal(store.getSnapshot().phase, "pending", "stale commit for the abandoned target");
    assert.equal(store.getSnapshot().committed, false);

    store.commit("/dealer/support", "route");
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
    assert.equal(store.getSnapshot().id, 2);
    assert.deepEqual(
      store.history().map((r) => r.outcome),
      ["cancelled", "ready"]
    );
  });

  it("treats a double click on the same destination as one transition", () => {
    const { store } = setup();
    assert.equal(store.begin("/dealer/orders", "link"), 1);
    assert.equal(store.begin("/dealer/orders?", "link"), 1);
    assert.equal(store.history().length, 1);
  });

  it("adopts a server redirect to a different route", () => {
    const { store, flush } = setup();
    store.begin("/dealer/orders/new", "link");
    store.commit("/dealer/login", "route");
    store.settle();
    flush();
    const snap = store.getSnapshot();
    assert.equal(snap.phase, "ready");
    assert.equal(snap.committedKey, "/dealer/login");
  });

  it("finishes when the server redirects back to the starting route", () => {
    const { store, flush } = setup();
    store.begin("/dealer/admin", "link");
    store.commit("/dealer", "route");
    flush();
    assert.equal(store.getSnapshot().phase, "pending", "a route signal for the origin is not a commit");
    store.commit("/dealer", "history");
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
  });

  it("waits for the committed route's effects, so a redirect hand-off is not mistaken for ready", () => {
    const { store, flush } = setup();
    store.begin("/dealer/orders/new", "link");
    store.commit("/dealer/orders/new", "route");
    flush();
    assert.equal(store.getSnapshot().phase, "pending", "effects of the commit have not run yet");

    // Next's redirect boundary replaces from an effect of that commit.
    assert.equal(store.begin("/dealer/orders", "router"), 2);
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "pending");

    store.commit("/dealer/orders", "route");
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
    assert.equal(store.getSnapshot().committedKey, "/dealer/orders");
  });

  it("ignores Next's history write for a commit the route signal already reported", () => {
    const { store, flush } = setup();
    store.begin("/dealer/orders", "link");
    store.commit("/dealer/orders", "route");
    store.commit("/dealer/orders", "history");
    flush();
    assert.equal(store.getSnapshot().phase, "pending", "still waiting for the commit's effects");
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
  });

  it("does not start for the view already on screen", () => {
    const { store } = setup();
    assert.equal(store.begin("/dealer", "link"), null);
    assert.equal(store.begin("/dealer/", "router"), null);
    assert.equal(store.getSnapshot().phase, "idle");
  });

  it("cancels when navigating back to the uncommitted origin", () => {
    const { store } = setup();
    store.begin("/dealer/orders", "link");
    assert.equal(store.begin("/dealer", "popstate"), null);
    assert.equal(store.getSnapshot().phase, "cancelled");
  });

  it("fails and cancels only the pending transition", () => {
    const { store, flush } = setup();
    store.fail(new Error("idle error"));
    assert.equal(store.getSnapshot().phase, "idle");

    store.begin("/dealer/orders", "link");
    store.commit("/dealer/orders", "route");
    store.fail(new Error("render blew up"));
    flush();
    assert.equal(store.getSnapshot().phase, "failed");
    assert.equal(store.getSnapshot().error, "render blew up");

    store.begin("/dealer/support", "link");
    store.cancel();
    assert.equal(store.getSnapshot().phase, "cancelled");
  });

  it("keeps boundary and hold counts balanced across stale and repeated releases", () => {
    const { store, flush } = setup();
    const a = store.boundaryMount();
    const b = store.boundaryMount();
    a();
    a();
    assert.equal(store.getSnapshot().boundaries, 1);
    b();
    assert.equal(store.getSnapshot().boundaries, 0);

    const h1 = store.hold("x");
    const h2 = store.hold("x");
    h1();
    h1();
    assert.equal(store.getSnapshot().holds, 1);
    h2();
    assert.equal(store.getSnapshot().holds, 0);
    flush();
    assert.equal(store.getSnapshot().phase, "idle");
  });

  it("a fallback still mounted from an earlier view blocks readiness until it goes", () => {
    const { store, flush } = setup();
    const unmount = store.boundaryMount();
    store.begin("/dealer/orders", "link");
    store.commit("/dealer/orders", "route");
    store.settle();
    flush();
    assert.equal(store.getSnapshot().phase, "pending");
    unmount();
    flush();
    assert.equal(store.getSnapshot().phase, "ready");
  });

  it("records real lifecycle timings", () => {
    const { store, flush, tick } = setup();
    const id = store.begin("/dealer/orders", "link")!;
    tick(5);
    store.markActivated(id);
    const unmount = store.boundaryMount();
    tick(100);
    store.commit("/dealer/orders", "route");
    store.settle();
    tick(400);
    unmount();
    flush();
    tick(16);
    store.markDismissed(id);
    const [record] = store.history();
    assert.equal(record.outcome, "ready");
    assert.equal(span(record, "begin", "activated"), 5);
    assert.equal(span(record, "begin", "commit"), 105);
    assert.equal(span(record, "begin", "ready"), 505);
    assert.equal(span(record, "ready", "dismissed"), 16);
  });

  it("notifies subscribers with a new snapshot object per change", () => {
    const { store } = setup();
    const seen: string[] = [];
    const off = store.subscribe(() => seen.push(store.getSnapshot().phase));
    const before = store.getSnapshot();
    store.begin("/dealer/orders", "link");
    assert.notEqual(store.getSnapshot(), before);
    off();
    store.cancel();
    assert.deepEqual(seen, ["pending"]);
  });
});
