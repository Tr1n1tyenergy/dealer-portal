/**
 * One booking run per order at a time. A run holds `bookingStartedAt`; the lock counts as abandoned only
 * after BOOKING_LOCK_MS, longer than the order page's 300 s maxDuration, so a live run is never taken over.
 */
export const BOOKING_LOCK_MS = 5 * 60_000;

/** True while a booking run started at `startedAt` may still be running. */
export function bookingRunning(startedAt: Date | null, now: Date = new Date()): boolean {
  return startedAt != null && now.getTime() - startedAt.getTime() < BOOKING_LOCK_MS;
}
