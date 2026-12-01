# Friday polish: review fixes and dealer-meeting fixes — design

**Date:** 1 Dec 2026 · **Branch:** `fix/booking-pay-analytics` (already carries meeting items 2, 3 and 6: 83d388a, 53c1256, bfca5d5) · **Deadline:** dealers' meeting, Friday 4 Dec 2026 · **Owner:** Adrian (decisions), Claude (build)

## Intent and the why

Two inputs land on one branch before Friday's dealers' meeting:

1. **The code review of items 2, 3 and 6** (1 Dec) found that the Pay fix only covers an order's own page, that the new Analytics CSV breaks in Excel and lacks the formula protection every other export has, and that the export can only pull "to date" ranges. Adrian approved the reviewer's fixes and my picks.
2. **The honest system and UI review** (1 Dec, `D:\Downloads\Dealer portal files\system-ui-review-2026-12-01\index.html`) listed what dealers and staff would notice on Friday: wrong-looking money, raw status codes in the activity feed, clipped and misaligned elements, misleading copy on the dealer sign-in page, and booking steps that are never flagged as stuck. Adrian asked for these on the same branch.

Success on Friday: a dealer with two unpaid orders pays the one they mean; staff can export any day, week, month or year and open it in Excel; nothing on the screens shown to dealers or staff looks broken or reads like code.

## Goals

**A. From the code review (all approved by Adrian)**

- **A1. Pay with several unpaid orders.** In the dealer Orders list (and its "Needs Payment" tab), every order with a balance has its own **Pay** action. Pressing it opens that order's page with the Pay popup already open (approach b, chosen by Adrian). The hero **Pay** button outside an order's page (Dashboard, Orders, stock-reporting shells, place-order page) opens the popup directly only when exactly one order has a balance; with two or more, it becomes a link to `/dealer/orders?view=payment` labelled to say how many PFIs are waiting.
  - **Claude's call (builder check):** "Needs Payment" today lists PFI_ISSUED, AWAITING_PAYMENT and PAYMENT_EXCEPTION (`src/lib/orders/dealer-views.ts`). The Pay count uses AWAITING_PAYMENT, PAYMENT_EXCEPTION and PAYMENT_VERIFICATION with a balance left (`src/lib/dealer/pay-pfi.ts`). Both become **"orders with money still owed on their PFI"**: those statuses plus PFI_ISSUED, filtered by a balance above zero. The hero's "N PFIs waiting" then always equals what the Needs Payment tab lists.
- **A2. Export by any period.** The Analytics export gets a period (Day, Week, Month, Year) plus a date, like the staff stock-reporting screens, and uses the same `resolvePeriodBounds` (`src/lib/stock-reporting/staff-reconciliation.ts`) instead of the export's own window code. **Trap (builder check):** `resolvePeriodBounds` returns UTC-midnight dates for Nairobi calendar days. Orders are filtered by exact creation time, so the bounds must be shifted by the Nairobi offset (`NAIROBI_OFFSET_MS`, i.e. −3 h) before querying, otherwise every period starts and ends 3 hours late. A test pins this. Default: this month (today's date). "Custom" range is not offered here (see non-goals).
- **A3. Excel-safe CSV.** The export starts with the UTF-8 BOM (`\uFEFF`) and uses CRLF line ends, like `records-export.ts`, and every text cell goes through `sanitizeSpreadsheetText` before `csvEscape`.
- **A4. Reviewer's minor points.**
  - The range or period check uses an own-property check (`Object.hasOwn` or an explicit list), so `constructor` etc. answer 400.
  - CSV median rows say "median hours, orders placed in this period".
  - `odooAnswerText` decodes the common HTML entities (`&amp; &lt; &gt; &quot; &#39; &nbsp;`).
  - The export writes one activity-log entry (who, period, date).
  - The `.sa-export` CSS uses the file's existing tokens (`--so-line`, `--so-muted`, `--sa-pms`, `--sa-xs`) instead of hard-coded values.
  - The stale comments in `dealer-hero-actions.tsx` and `dealer-shell.tsx` describe the order-page override.

**B. From the system/UI review (details are Claude's proposals, approved with the scope)**

- **B1. Stuck limits for the booking steps** in `STUCK_LIMIT_HOURS` (`src/lib/insights/live.ts`): ORDER_BOOKED 2 h, WAITING_KRA_INVOICE 2 h, KRA_INVOICE_RECEIVED 4 h, DEPOT_DOCS_RECEIVED 24 h.
- **B2. Money always shows two decimals** in the staff Home formatter (`shortKes` in `src/lib/retail/staff-home.ts`, line ~147, uses `minimumFractionDigits: 0`), e.g. "KES 5,401,883.50". **Claude's call:** Analytics keeps its deliberately compact tiles ("KES 5.4M"); only full amounts gain cents.
- **B3. Readable activity feed on staff Home.** `src/app/intelligence/retail/(home)/page.tsx:~320` builds "DO-… updated to pfi pending". It reuses `eventText` from `src/lib/insights/live.ts` (as Analytics' "Happening now" does) so both read the same. **Claude's call (builder check):** Home's richer special texts (PFI issued with its number; in transit from <depot>; payment confirmed) move **into** `eventText`, so Analytics gains them too, and its tests are updated. Home's wrong DELIVERED text ("released to <station>") becomes "Delivered to <station>". Home already lists payments from the payments table ("X has just paid for REF"), so the status-history PAYMENT_SUBMITTED line is not shown on Home, to avoid the same payment appearing twice.
- **B4. Alignment and clipping (staff order page, Home, Settings):**
  - The tracker circles all sit on one line (staff order page, `staff-orders.css`).
  - Document names in the Documents card wrap to two lines instead of cutting off ("Pro Forma Invoi…").
  - The Order Activity list is never cut mid-entry: it shows whole entries and scrolls, or shows all.
  - The Settings table header "Transport Margin" is not clipped.
  - On phones, the order status pill sits on its own line, not over the order number.
  - The "No driver record was attached" message has the card's padding (`order-transport.tsx:73`, `.po-tx__missing`).
  - The Home KPI note "Longest wait: … (32 days 1 h)" does not break between the number and its unit.
- **B5. Dealer sign-in copy.** The dealer sign-in has its own markup in `src/app/dealer/login/page.tsx`. `PortalLogin` (`src/components/access/portal-login.tsx`) is used only by staff and depot sign-in, but its `BrandPanel` also draws the left panel of the activation page for all three portals. **Claude's call (builder check):** change `/dealer/login`, and give `BrandPanel` an eyebrow that says "Trinity Dealer Portal" when it is drawn for dealers (so `/dealer/activate` matches). Staff and depot screens stay exactly as they are.
  - the eyebrow reads "Trinity Dealer Portal" on the dealer sign-in;
  - the headline reads "Order fuel, pay your PFI and track the truck." (no "seamlessly");
  - the three badges ("Secure Access", "Role Based Access", "Audit Logging") are removed from the **dealer** sign-in only.

  Staff and depot sign-in keep their text and badges.

## Non-goals

- Item 5 (staff edit an order), the dealer credit question and the trucks-after-booking question stay parked.
- No redesign of the depot board, the page headers (photo banner), the CSS system, or the Analytics month comparison. These are in the review's "next week / then" list.
- No custom from–to range in the Analytics export (stock reporting has one; nobody asked for it here).
- No change to the Odoo user's rights. That is the Odoo admin's work.
- No font change (Inter stays, per Adrian 25 Nov).

## Anti-goals (would make this a failure even if it "works")

- Any Pay control that can open a PFI other than the one the dealer clearly picked.
- An export that opens garbled in Excel, or lets a name start a formula.
- Visual fixes that break the phone layouts fixed on 30 Nov (#111): no new sideways scroll or cut-off at 390 px.
- Changing wording or money format in one place but not in a place that shares the same formatter or wording function (e.g. Home vs Analytics activity both use `eventText`).

## Constraints

- Next.js 15 App Router, React 19, vanilla CSS per area (no Tailwind for new work), Inter everywhere.
- Test-first (`superpowers:test-driven-development`); `npm test` and `npm run test:db` both green; `next build` passes; browser sweep of the touched screens at 390 and 1366 px in Chromium, Firefox and WebKit.
- No migration needed and none allowed for this work.
- Commits without attribution lines (Adrian's rule).

## Approaches

**For A1 (the only real choice):**
- **(a)** Open the Pay popup inline from each list row. The list would load every order's PFI and payments, and each row would mount its own popup. That is heavier and more code.
- **(b) Chosen by Adrian:** each row's Pay goes to that order's page with the popup open. This reuses the item 3 fix (an order's page pays that order) and needs only an "open on arrival" switch (e.g. `?pay=1`). It also shows the dealer which order they are paying.

Everything else has one sensible way, and each reuses existing code: `resolvePeriodBounds`, `sanitizeSpreadsheetText`, `eventText`, and the existing BOM pattern.

## Calls Claude made (for Adrian to check)

- Needs Payment = orders with money still owed (A1).
- Dealer activation shows "Trinity Dealer Portal" too (B5).
- Home's richer activity texts move into the shared wording; delivered text fixed; payment shown once on Home (B3).
- Analytics money tiles stay compact (B2).
- Stuck limits 2 h / 2 h / 4 h / 24 h; headline "Order fuel, pay your PFI and track the truck." (B1, B5).

## Left to the builder

- Exact markup and CSS for the per-row Pay action (match the existing `do__action` row actions and brand yellow) and for the hero link text with several PFIs.
- How the order page reads "open on arrival" (search param read on the server, passed to `PayPfiPanel` as an initial-open prop) and removing the param after opening is optional.
- Exact CSS for each B4 fix, as long as 390 px and 1366 px both look right in all three engines.
- Test names and placement, following the existing test files.
