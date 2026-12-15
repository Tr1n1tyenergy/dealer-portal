type Register = (callback: () => Promise<unknown>) => void;

function nextAfter(callback: () => Promise<unknown>) {
  // Loaded lazily so plain Node scripts and tests can import callers without a Next request.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { after } = require("next/server") as typeof import("next/server");
  after(callback);
}

/**
 * Run `work` after the response is sent. after() gets the work's promise, so Vercel keeps the function alive
 * until it settles; `after(() => { void work(); })` let Vercel freeze it on the first outbound call.
 * Outside a request (scripts, tests) the work just runs.
 */
export function runAfterResponse(work: () => Promise<unknown>, register: Register = nextAfter): void {
  try {
    register(() => work());
  } catch {
    void work();
  }
}
