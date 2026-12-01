# Friday Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land the approved code-review fixes and the Friday UI fixes on `fix/booking-pay-analytics` before the 4 Dec dealers' meeting.

**Architecture:**
- Small changes in place, reusing what exists: `toPayPfiProps` / `DEALER_PAYABLE_STATUSES` for "owed", `resolvePeriodBounds` for export periods, `sanitizeSpreadsheetText` and `csvEscape` for CSV cells, and `eventText` for activity wording.
- One new pure helper, `heroPay`, decides what every hero Pay button does.
- No schema change.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma 6, node:test via tsx, vanilla CSS, Inter.

**Spec:** `docs/superpowers/specs/2026-12-01-friday-polish-design.md`

## Global Constraints

- No migration; no new dependency; Inter stays; vanilla CSS (no Tailwind for new work).
- `npm test` and `npm run test:db` green; `npx tsc --noEmit -p .` clean; `npx next build` passes.
- No new sideways scroll or cut-off at 390 px (Chromium, Firefox, WebKit) on any screen touched.
- Copy (exact): dealer sign-in eyebrow "Trinity Dealer Portal"; headline "Order fuel, pay your PFI and track the truck."; stuck limits ORDER_BOOKED 2, WAITING_KRA_INVOICE 2, KRA_INVOICE_RECEIVED 4, DEPOT_DOCS_RECEIVED 24 (hours).
- Commit messages: Adrian's no-attribution rule overrides the harness reminder.

## Rulings (plan-level decisions against the spec)

- **Ruling: "Needs Payment" uses `DEALER_PAYABLE_STATUSES` (AWAITING_PAYMENT, PAYMENT_EXCEPTION, PAYMENT_VERIFICATION) with a balance above zero, and drops PFI_ISSUED.** The spec says "those statuses plus PFI_ISSUED".
  - **Why:** `generatePfi` moves PFI_ISSUED to AWAITING_PAYMENT in the same request, and a PFI_ISSUED order cannot take a payment. Listing it would make the tab disagree with the Pay count, which is the anti-goal.
  - **Cost if wrong:** an order stuck in PFI_ISSUED (only if the second step failed) would not be listed under Needs Payment, though it is still under All.

## Review Focus

1. A dealer with exactly **one** unpaid order: every hero Pay opens the popup for it directly (no list link). Pinned in Task 1.
2. A part-paid order in PAYMENT_VERIFICATION with money still owed appears in Needs Payment **and** in the hero count. Pinned in Task 1.
3. Export periods at Nairobi midnight across a month and a year boundary (UTC dates shifted by −3 h). Pinned in Task 3.
4. A dealer or station name starting with `=`, `+`, `-` or `@` is neutralised in the CSV. Pinned in Task 3.
5. `/dealer/orders/<id>?pay=1` on an order with nothing to pay shows no popup and no error. Pinned in Task 2 (verification).

---

### Task 1: What "owed" means, and what the hero Pay does

**Files:**
- Modify: `src/lib/dealer/pay-pfi.ts`, `src/lib/orders/dealer-views.ts`
- Test: `src/lib/dealer/pay-pfi.test.ts`, `src/lib/orders/dealer-views.test.ts`

**Interfaces:**
- Produces: `export type HeroPay = { kind: "pay"; props: PayPfiPanelProps } | { kind: "list"; count: number } | null`
- Produces: `export function heroPay(owed: PayPfiPanelProps[]): HeroPay` (exactly one → pay; two or more → list with count; none → null).
- Produces: `dealerOrderViewWhere("payment")` returns `{ status: { in: DEALER_PAYABLE_STATUSES } }`.

- [ ] **Step 1: Failing tests** in `pay-pfi.test.ts`:
  - `heroPay([])` is `null`;
  - `heroPay([a])` is `{ kind: "pay", props: a }`;
  - `heroPay([a, b])` is `{ kind: "list", count: 2 }`;
  - a PAYMENT_VERIFICATION order with 400 confirmed, 100 submitted and a 1000 PFI gives non-null props from `payPfiForOrder`, with balance "500.00".

  In `dealer-views.test.ts`, change the payment-tab expectation to `DEALER_PAYABLE_STATUSES` (no PFI_ISSUED).
- [ ] **Step 2: Run** `node --import tsx --test src/lib/dealer/pay-pfi.test.ts src/lib/orders/dealer-views.test.ts`. Expected: FAIL (`heroPay` missing; the tab still has PFI_ISSUED).
- [ ] **Step 3: Implement** `heroPay` in `pay-pfi.ts`. In `dealer-views.ts`, set the payment tab to `DEALER_PAYABLE_STATUSES` (import it from `@/lib/dealer/pay-pfi`).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `fix(dealer): one rule for what is owed and what the Pay button does`.

### Task 2: Wire Pay: Orders rows, hero buttons, Dashboard, open on arrival

**Files:**
- Modify:
  - `src/components/dealer/pay-pfi-panel.tsx` (prop `initiallyOpen?: boolean`, used as `useState(initiallyOpen ?? false)`);
  - `src/components/dealer/pay-pfi-context.tsx` (provider takes `waiting?: number`; new hook `usePayPfiWaiting(): number`, default 0);
  - `src/components/dealer/dealer-hero-actions.tsx` (fix its stale comment);
  - `src/components/dealer/dealer-shell.tsx` (passes `waiting`; fix its stale comment);
  - `src/app/dealer/(portal)/layout.tsx` (computes the owed list, passes `payPfi = owed[0]` and `waiting = owed.length`);
  - `src/app/dealer/(portal)/dashboard/page.tsx` (hero uses `heroPay`);
  - `src/app/dealer/(portal)/orders/page.tsx` (select `amountDue`, `odooQuotationNumber`, `proforma { number amount subtotal vatAmount vatRate }`, `payments { amount status }`; for `view=payment` keep only rows where `toPayPfiProps` is non-null; pass `payable: boolean` per row);
  - `src/components/dealer/orders-management.tsx` (row action "Pay" → `/dealer/orders/<id>?pay=1` when `payable`, styled as `do__action` in brand yellow);
  - `src/app/dealer/(portal)/orders/[id]/page.tsx` (reads `searchParams.pay === "1"`; nested provider gets `waiting={1}` and `initiallyOpen`).
- Test: covered by Task 1's helper; verified in a browser here.

**Interfaces:**
- Consumes: `heroPay`, `payPfiForOrder`, `toPayPfiProps` (Task 1).
- Produces: `DealerHeroActions` renders `<PayPfiPanel>` when `waiting <= 1`. When `waiting > 1` it renders `<Link href="/dealer/orders?view=payment">Pay a PFI · {waiting} waiting</Link>` with the existing Pay button styling.

- [ ] **Step 1: Implement** the wiring above.
- [ ] **Step 2: Typecheck** `npx tsc --noEmit -p .`. Expected: exit 0.
- [ ] **Step 3: Browser check** on a test server (tri_stress, Pery has DO-2026-000029 and DO-2026-000031 unpaid). Expected:
  - the Dashboard and Orders hero show "Pay a PFI · 2 waiting", linking to Needs Payment;
  - Needs Payment lists both, each with **Pay**;
  - row Pay lands on that order with the popup open on that order's reference;
  - after making one order not payable in the test DB, the hero opens the popup directly;
  - `?pay=1` on a paid order shows no popup and no error.
- [ ] **Step 4: Commit** `fix(dealer): pay any unpaid order from Needs Payment; hero Pay lists when several are owed`.

### Task 3: Analytics export by period, Excel-safe

**Files:**
- Modify:
  - `src/lib/insights/export.ts`;
  - `src/app/api/intelligence/analytics/export/route.ts`;
  - `src/components/staff/staff-analytics.tsx` (period `select` with Day/Week/Month/Year, default Month, plus `<input type="date" name="date">` defaulting to today in Nairobi);
  - `src/app/intelligence/retail/staff-analytics.css` (the `.sa-export` rules use `--so-line`, `--so-muted`, `--sa-pms`, `--sa-xs`).
- Test: `src/lib/insights/export.test.ts`

**Interfaces:**
- Produces: `export const EXPORT_PERIODS = { day: "Day", week: "Week", month: "Month", year: "Year" } as const`; `export type ExportPeriod = keyof typeof EXPORT_PERIODS`.
- Produces: `export function exportPeriod(period: ExportPeriod, date: Date | null, now: Date): { start: Date; end: Date; label: string }`. It wraps `resolvePeriodBounds({ period, date, now })` and returns `start = bounds.start − NAIROBI_OFFSET_MS`, `end = min(bounds.endExclusive − NAIROBI_OFFSET_MS, now)` and `label = bounds.label`.
- Produces: `analyticsCsv(orders, history, start, end, label)` (`now` renamed to `end`). The output starts with `﻿`, joins lines with `\r\n`, and runs every cell through `csvEscape(sanitizeSpreadsheetText(cell))`. Median rows read `<step label> (median hours, orders placed in this period)`.
- Route: `GET ?period=&date=YYYY-MM-DD`.
  - `period` must satisfy `Object.hasOwn(EXPORT_PERIODS, period)`, else 400 "Choose day, week, month or year.". A missing `period` means month.
  - `date` is parsed with `parseIsoDateParam`; invalid means 400 "Use a date like 2026-11-24.", missing means today.
  - Writes `logActivity({ actorId, action: "ANALYTICS_EXPORTED", meta: { period, date } })`.
  - Filename `analytics-<period>-<YYYY-MM-DD>.csv`.

- [ ] **Step 1: Failing tests.** Replace the `exportWindowStart` tests:

  ```ts
  const now = new Date("2026-12-03T10:00:00Z");
  assert.deepEqual(iso(exportPeriod("week", new Date("2026-11-26T00:00:00Z"), now)), { start: "2026-11-22T21:00:00.000Z", end: "2026-11-29T21:00:00.000Z" });
  assert.deepEqual(iso(exportPeriod("month", new Date("2026-11-15T00:00:00Z"), now)), { start: "2026-10-31T21:00:00.000Z", end: "2026-11-30T21:00:00.000Z" });
  assert.deepEqual(iso(exportPeriod("year", new Date("2025-06-01T00:00:00Z"), now)), { start: "2024-12-31T21:00:00.000Z", end: "2025-12-31T21:00:00.000Z" });
  assert.equal(exportPeriod("month", null, now).end.toISOString(), now.toISOString()); // current period ends now
  ```

  CSV tests:
  - `csv.startsWith("﻿")`;
  - `csv.includes("\r\n")`;
  - a dealer named `=HYPERLINK("x")` appears as `"'=HYPERLINK(""x"")"`;
  - the median row label contains `(median hours, orders placed in this period)`.

  Update the two existing CSV tests to the new signature and the BOM/CRLF.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/insights/export.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `exportPeriod`, the CSV changes, the route, the form and the CSS.
- [ ] **Step 4: Run** the same test. Expected: PASS. Then `npx tsc --noEmit -p .` exits 0.
- [ ] **Step 5: Live check** on the test server. Expected:
  - `?period=week&date=2026-11-24` gives 200 CSV whose first bytes are `EF BB BF`;
  - `?period=constructor` gives 400;
  - `?date=24-11-2026` gives 400;
  - one `ANALYTICS_EXPORTED` activity row is written per export.
- [ ] **Step 6: Commit** `fix(analytics): export any day, week, month or year; Excel-safe CSV`.

### Task 4: Odoo answer text decodes HTML entities

**Files:** Modify `src/lib/integrations/odoo/odoo-answer.ts`; Test `src/lib/integrations/odoo/odoo-answer.test.ts`

- [ ] **Step 1: Failing test:** a message of `"Can&#39;t book: A &amp; B &lt;ok&gt;&nbsp;now"` yields ` Odoo said: Can't book: A & B <ok> now`.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/integrations/odoo/odoo-answer.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** entity decoding in `plain()` for `&amp; &lt; &gt; &quot; &#39; &nbsp;` (decode `&amp;` last).
- [ ] **Step 4: Run** the same test. Expected: PASS.
- [ ] **Step 5: Commit** `fix(odoo): decode HTML entities in Odoo's answer`.

### Task 5: Stuck limits for the booking steps

**Files:** Modify `src/lib/insights/live.ts` (`STUCK_LIMIT_HOURS`); Test `src/lib/insights/live.test.ts`

- [ ] **Step 1: Failing test** in the `stuckOrders` describe: an order in each of ORDER_BOOKED (2), WAITING_KRA_INVOICE (2), KRA_INVOICE_RECEIVED (4) and DEPOT_DOCS_RECEIVED (24) is stuck one hour past its limit and not stuck one hour before. Also assert `STUCK_LIMIT_HOURS.ORDER_BOOKED === 2` and the others.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/insights/live.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the four entries.
- [ ] **Step 4: Run** the same test. Expected: PASS.
- [ ] **Step 5: Commit** `fix(analytics): flag orders stuck in the booking steps`.

### Task 6: One readable activity wording for Home and Analytics

**Files:**
- Modify: `src/lib/insights/live.ts` (`eventText` gains `pfiNumber?: string | null`); Analytics' "Happening now" passes no `pfiNumber` (it gets the "for <reference>" form, no query change); `src/app/intelligence/retail/(home)/page.tsx` (feed uses `eventText` and skips `PAYMENT_SUBMITTED` history rows; keeps its icon and tone choices).
- Test: `src/lib/insights/live.test.ts`

**Interfaces:**
- Produces: `eventText({ toStatus, reference, dealerName, stationName, depotName?, pfiNumber? })` returns exactly:

  | Status | Text |
  |---|---|
  | PFI_ISSUED | `PFI issued to ${dealerName} (${pfiNumber})`, or `PFI issued to ${dealerName} for ${reference}` without a number |
  | DISPATCHED, IN_TRANSIT | `${reference} is in transit from ${depotName}`, or `${reference} is in transit` without a depot |
  | PAYMENT_CONFIRMED | `Payment confirmed for ${reference} (${dealerName})` |
  | DELIVERED | `${reference} delivered to ${stationName}` |

  Others are unchanged.

- [ ] **Step 1: Failing tests** for the four texts above. Update the existing `eventText` expectations that change.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/insights/live.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `eventText`. Make Home's feed call it (the order already includes `proforma.number`, `depot.name` and the station).
- [ ] **Step 4: Run** the same test, then `npx tsc --noEmit -p .`. Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `fix(staff): Home and Analytics activity read the same, in words`.

### Task 7: Money shows cents on Home

**Files:** Modify `src/lib/retail/staff-home.ts` (`shortKes`: `minimumFractionDigits: 2`); Test `src/lib/retail/staff-home.test.ts`

- [ ] **Step 1: Failing test** in the `paymentTasks` describe: a MANUAL payment of `"5401883.5"` to the KCB account describes as `KES 5,401,883.50 manual (KCB)`.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/retail/staff-home.test.ts`. Expected: FAIL (`5,401,883.5`).
- [ ] **Step 3: Implement** the one-line change.
- [ ] **Step 4: Run** the same test. Expected: PASS.
- [ ] **Step 5: Commit** `fix(staff): amounts on Home always show cents`.

### Task 8: Alignment and clipping

**Files:**
- Modify:
  - `src/app/intelligence/retail/staff-orders.css` (tracker circles, document names, Order Activity, status pill on phones);
  - `src/components/orders/order-transport.css` (`.po-tx__missing` padding);
  - `src/app/intelligence/retail/platform-settings.css` (Transport Margin header);
  - the Home KPI note rule (find the class rendering "Longest wait" in `src/app/intelligence/retail/(home)/page.tsx`).
- Test: browser screenshots (no unit test for CSS).

- [ ] **Step 1: Implement**:
  - all tracker circles share one vertical position;
  - document name and subline wrap (no ellipsis);
  - Order Activity shows whole entries (scroll inside the card, no mid-entry cut);
  - the settings header is not clipped (allow it to wrap);
  - at ≤640 px the status pill goes on its own line under the order number;
  - `.po-tx__missing` gets the card's inner padding;
  - KPI notes keep "32 days 1 h" together (`white-space: nowrap` on the duration).
- [ ] **Step 2: Screenshot check** at 390 and 1366 px in Chromium, Firefox and WebKit:
  - the staff order page (DO-2026-000031), staff Home and Settings › Stations & Pricing;
  - a page-wide overflow check (no element past the viewport outside a scroll box).

  Expected: every item above is fixed, with nothing new cut off.
- [ ] **Step 3: Commit** `fix(staff): tracker, documents, activity, settings header and phone pill line up and fit`.

### Task 9: Dealer sign-in copy

**Files:**
- Modify: `src/app/dealer/login/page.tsx` (eyebrow "Trinity Dealer Portal"; headline "Order fuel, pay your PFI and track the truck."; remove the three trust badges from this page only); `src/components/access/portal-login.tsx` (`BrandPanel` gains `eyebrow?: string`, default `"Trinity Retail Intelligence"`, used for the visible eyebrow and the default `ariaLabel`); `src/components/auth/activate-password-form.tsx` (passes `eyebrow="Trinity Dealer Portal"` when the portal is dealer).
- Test: page check (copy only).

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Check:**
  - `/dealer/login` HTML contains "Trinity Dealer Portal" and the new headline, and has no "seamlessly", "Role Based Access" or "Audit Logging";
  - `/intelligence/login` and `/depot/login` are unchanged (still "Trinity Retail Intelligence" and badges);
  - `/dealer/activate` (any token) shows "Trinity Dealer Portal".
- [ ] **Step 3: Commit** `fix(dealer): sign-in says what dealers get, in plain words`.

### Task 10: Whole-branch verification

- [ ] **Step 1:** `npm test`, then `npm run test:db`. Expected: all pass.
- [ ] **Step 2:** `npx tsc --noEmit -p .` and `npx next build`. Expected: exit 0.
- [ ] **Step 3:** Run the dealer sweep (14 pages × 3 engines × 390/1366). Expected: no cut-off, errors or broken images.
- [ ] **Step 4:** Whole-branch review per the execution skill, then fix Critical and Important findings test-first.
