# Double booking + Activity Logs layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One booking run per order at a time, a visible "booking in progress" state, and a readable Activity Logs table.

**Architecture:** A 5-minute booking lock shared by every path (no `force`), released only by the run that took it; the staff order page reads the lock to replace the Book order button. Activity Logs gets CSS and a two-line date cell.

**Tech Stack:** Next.js 15 App Router, Prisma 6, node:test via tsx (`npm test`, `npm run test:db`).

**Spec:** `docs/superpowers/specs/2026-12-15-double-booking-and-activity-log-design.md`

## Global Constraints
- Lock age limit: `BOOKING_LOCK_MS = 5 * 60_000` (order page `maxDuration` is 300 s).
- No `force` option anywhere in the booking path.
- In-progress copy: "Booking in Odoo… started HH:MM. Refresh in a minute." (Kenya time, 24 h).
- One font (Inter); no new dependencies; commits without AI attribution lines.

## Review Focus
1. Book order pressed (second tab) while the background booking runs → one Odoo booking call, page shows "in progress".
2. A run older than 30 s but younger than 5 min is still treated as running (Odoo calls take up to 180 s).
3. A slow run whose lock was taken over after 5 min must not clear the newer run's lock when it finishes.
4. A run that throws still releases its lock so Book order can retry (existing test "lets Book order try again after Odoo fails").
5. Activity Logs at 1366 px: date, time, names and headers not cut off; filters not overlapping.

---

### Task 1: Booking lock shared by every path

**Files:**
- Create: `src/lib/orders/booking-lock.ts`, `src/lib/orders/booking-lock.test.ts` (add to the `test` script in `package.json`)
- Modify: `src/lib/orders/service.ts` (`continuePaidOrder`), `src/lib/orders/internal-order-actions.ts` (drop `force` in `resumeBookingIfNeeded` and its 3 callers)
- Test: `src/lib/orders/booking.db.test.ts`

**Interfaces:**
- Produces: `BOOKING_LOCK_MS: number`; `bookingRunning(startedAt: Date | null, now?: Date): boolean` (true when `startedAt` is within `BOOKING_LOCK_MS` of `now`); `continuePaidOrder(orderId: string, actorId: string, odoo?: OdooClient): Promise<void>`; `resumeBookingIfNeeded(orderId: string, actorId: string): Promise<void>`.

- [ ] **Step 1: Failing DB tests** in `booking.db.test.ts`:
  - `"books once when Book order is pressed while the background booking runs"`: start `continuePaidOrder(id, actor, odoo)` and `continuePaidOrder(id, actor, odoo, { force: true })` together behind a gate → `odoo.calls() === 1`. (Today's Book order path passes `force`; after Step 3 the second call drops the 4th argument — same path, see ruling.)
  - `"treats a booking started 60 seconds ago as still running"`: set `bookingStartedAt = now − 60 s`, call → `calls() === 0`; set `now − 6 min`, call → `calls() === 1`, status `DEPOT_DOCS_RECEIVED`.
  - `"a slow run does not clear a newer run's lock"`: fake Odoo, during the call, sets `bookingStartedAt` to a fixed newer date D (another run took over) → after the call `bookingStartedAt` equals D.
- [ ] **Step 2: Run** `npm run test:db` → the three new tests fail (2 calls; 1 call; null).
- [ ] **Step 3: Implement** `booking-lock.ts`; in `continuePaidOrder` claim with `updateMany` (free or older than `BOOKING_LOCK_MS`), keep the claim `Date`, release with `updateMany({ where: { id, bookingStartedAt: claim } })`; remove `options`; remove `force` from `resumeBookingIfNeeded` and callers.
- [ ] **Step 4: Unit test** `booking-lock.test.ts`: `bookingRunning(null) === false`; 4 min ago → true; 6 min ago → false.
- [ ] **Step 5: Run** `npm test` and `npm run test:db` → new tests pass; only the known pre-existing failures remain.
- [ ] **Step 6: Commit** "Admin: book a paid order once, whatever starts the booking".

### Task 2: "Booking in progress" on the staff order page

**Files:**
- Modify: `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`, `src/components/staff/staff-order-actions.tsx`

**Interfaces:**
- Consumes: `bookingRunning` from Task 1.
- Produces: `StaffOrderActions` prop `bookingStartedAt: string | null` (ISO, only when `bookingRunning`).

- [ ] **Step 1:** Page passes `bookingStartedAt` when `bookingRunning(order.bookingStartedAt)`; the Book order card then shows the in-progress copy with the Kenya-time start and no form/button.
- [ ] **Step 2: Verify** on the local server (mock Odoo can't book, so set `bookingStartedAt` on a PAYMENT_CONFIRMED test order in tri_audit): card shows in-progress; after clearing it, the button is back. Screenshot.
- [ ] **Step 3:** `npx tsc --noEmit`, lint, commit "Admin: show 'Booking in Odoo…' instead of a second Book order button".

### Task 3: Activity Logs layout

**Files:**
- Modify: `src/components/staff/activity-logs-panel.tsx` (`formatWhen` → date line + time line), `src/app/intelligence/retail/platform-settings.css` (`.al-filters`, `.al-table` column widths, `.al-user strong` wrap, table height)

- [ ] **Step 1:** Screenshot Activity Logs at 1366 and 1720 px (before).
- [ ] **Step 2:** Filters `grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr))` with Export on its own; When column fixed for "15 Dec 2026"; names wrap to 2 lines; Module/Station headers fit; table `max-height` taller.
- [ ] **Step 3:** Screenshot after at both widths and at 390 px; nothing cut off or overlapping.
- [ ] **Step 4:** tsc, lint, `npm run build`, commit "Admin: Activity Logs no longer squished".

### Final
- Whole-branch review (fresh reviewer), fixes test-first, then push commands + PR page for Adrian.
