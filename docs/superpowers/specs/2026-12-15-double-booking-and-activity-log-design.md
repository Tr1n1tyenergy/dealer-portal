# Double booking + Activity Logs layout — short design (approved 15 Dec 2026)

## Why
- Audit 14 Dec, finding 2: a paid order can be booked twice in Odoo. Confirm & Receipt starts booking in the
  background (`after()`), and the order page still offers an active **Book order** button. Both paths pass
  `force`, which skips the one-run lock, and the lock counts as abandoned after 30 s while one Odoo booking
  call may take up to 180 s. Result: two runs side by side → duplicate deliveries / reservations in Odoo.
- Activity Logs (Platform Settings) is squished: time, names and headers are cut off ("11:3", "MODULE / SECTIOI"),
  the five filters are forced into one row, and the table shows ~5 rows before it scrolls.

## Goals
1. Exactly one booking run per order at a time, whatever starts it (Confirm & Receipt, Book order, page-load resume).
2. Staff see that a booking is running instead of a button that starts a second one.
3. Activity Logs readable at laptop widths without cut-off dates, names or headers.

## Non-goals
- KPC delivery step running twice (audit finding 3) — separate fix.
- Showing the real person in Odoo — separate branch (Adrian chose "stamp the person": chatter note as the linked Odoo user).
- Any new Activity Logs features (filters, columns).

## Approaches (booking)
- **Picked: one lock for every path.** Delete `force`. A run claims the lock only when it is free or older than
  6 minutes (the booking pages' `maxDuration` is 300 s — the payment page was raised from 120 s — so a live run can never be older). A run releases only
  its own claim. Cost: if the platform kills a run, Book order returns after up to 6 minutes.
- Rejected: keep `force` but hide the button — a second tab or a stale page still forces a second run.
- Rejected: lock inside Odoo (check for an existing OUT picking before booking) — the portal already cancels
  sibling OUT pickings after the fact; preventing the second run is simpler and covers every Odoo side effect.

## Design
- `src/lib/orders/booking-lock.ts`: `BOOKING_LOCK_MS = 6 * 60_000`; `bookingRunning(startedAt, now)`.
- `continuePaidOrder(orderId, actorId, odoo)`: no options. Claim with `updateMany` (free or older than
  `BOOKING_LOCK_MS`), remember the claim time, release with `updateMany where bookingStartedAt = claim`.
- `resumeBookingIfNeeded` / Confirm & Receipt / Book order: no `force`.
- Order page: when `bookingRunning(order.bookingStartedAt)`, the Book order card shows
  "Booking in Odoo… started HH:MM (Kenya time). Refresh in a minute." with no button.
- Activity Logs: date and time on two lines; columns sized so When, User, Module and Station fit; names may wrap
  to two lines; filters wrap (auto-fit) instead of squeezing; the table box is taller.

## Left to the builder
- Exact column widths and table height, checked with screenshots at 1366 px and 1720 px.
