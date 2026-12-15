import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runAfterResponse } from "./after-response";

describe("runAfterResponse", () => {
  it("hands after() the work's promise, so the platform waits until the work is done", async () => {
    let done = false;
    let callback: (() => unknown) | null = null;
    runAfterResponse(
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        done = true;
      },
      (cb) => {
        callback = cb;
      }
    );
    const waitedOn = callback!();
    assert.ok(waitedOn instanceof Promise, "after() must receive a promise to wait on");
    await waitedOn;
    assert.equal(done, true);
  });

  it("still runs the work when after() is not available (scripts, tests)", async () => {
    let ran = false;
    runAfterResponse(
      async () => {
        ran = true;
      },
      () => {
        throw new Error("after() was called outside a request scope");
      }
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(ran, true);
  });
});
