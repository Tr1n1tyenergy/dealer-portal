# Phase 2B completion report — Dealer Credit Visibility

**Date:** 2026-12-15  
**Branch:** `feature/phase-2a-customer-credit` (local WIP; includes Phase 2A + 2B)  
**Scope:** Revised Mockup 11 (dashboard card only), Mockups 13–15

## A. Implementation summary

| Interface | Delivered |
|-----------|-----------|
| **Mockup 11 (revised)** | Preserved Images 01–02 hero, 3 KPIs, full-width tracker, Fuel Ordered / Orders / Today’s Prices / Messages. Added **Credit & Payments** card under Today’s Prices (right column stack). No Payments/Credit nav links. |
| **Mockup 13** | New `/dealer/credit` — hero, prepaid KPIs (Available / Allocated / Pending order payments / Advance Phase 3), tabs, search, date range, history table, Coming soon CTAs. |
| **Mockup 14** | Amendment banner + details; **Payment & Credit Summary** (V/R/A/P/settled/outstanding + progress); Revised PFI badge; hide Pay when fully settled. |
| **Mockup 15** | Pay PFI primary = **Full PFI Order Value**; Available Customer Credit block; Amount actually paid editable; existing submit path. |

## B. Existing functionality reused

- `getVerifiedPartnerCredit`, `settlementForOrder`, `allocateCreditToOrder`, `listCreditTransactions`
- `computeOrderSettlement` (V/R/A/C)
- `getCommittedAllocationCents`, `submitPayment` / `paymentAction`
- `OrderAmendment` history; dealer shell / hero plate; Pay PFI modal shell

## C. Financial integration

Dealer and staff share the same Phase 2A services. Dealer reads go through [`src/lib/credit/dealer-scope.ts`](../src/lib/credit/dealer-scope.ts) scoped to `session.user.dealerOrganizationId`.

**Scenario B hook:** `evaluateOrderCreditSettlement` after `generatePfi` — if live C covers V−R−A, allocates then advances to `PAYMENT_CONFIRMED` and resumes booking (same allocator; no second ledger).

## D. Dealer authorization

- `requireDealer()` + org id from session only
- Order/txn/PFI queries always `dealerOrganizationId: orgId`
- No staff credit actions exposed to dealers
- Credit history order links only to owned orders

## E. PFI behavior

- Modal primary amount = full current PFI (V)
- Available credit displayed separately; never auto-subtracted from amount field
- Dealer enters actual amount transferred (seeded with outstanding balance)

## F. Amendment behavior

- Latest successful `OrderAmendment` drives banner + expandable before/after quantities and values
- Current page quantities / PFI / settlement use latest order + proforma
- PFI doc shows **Revised** when `revision > 1`

## G. End-to-end financial evidence

| Path | Status |
|------|--------|
| Unit: settlement V/R/A/C, pay-pfi full V + credit props, display integrity, nav | Pass (local) |
| Live Odoo surplus / allocate / Scenario A–H staging walkthrough | **Not re-run in this session** — requires staff+dealer staging with real wallets |
| Mocked Odoo | Uses mock client zeros / faked ledger ids |

## H. Quotation approval and booking

- Automatic HOD approval **not** reintroduced
- Fully funded + unapproved quotation: Pay hidden; dealer copy “awaiting quotation approval”
- Booking still via `resumeBookingIfNeeded` / `continuePaidOrder` only when R+A ≥ V and status allows

## I. Phase 3 boundaries

- Make Credit Payment / Download Statement: disabled Coming soon
- Advance Balance KPI: “Not yet available”
- No Mockups 08/09/12 implementation

## J. Files changed (significant)

- `src/lib/credit/dealer-scope.ts` (+ test)
- `src/lib/credit/service.ts` — `evaluateOrderCreditSettlement`
- `src/lib/orders/service.ts` — post-PFI evaluate
- `src/lib/orders/state-machine.ts` — AWAITING_PAYMENT → PAYMENT_CONFIRMED
- `src/app/dealer/(portal)/dashboard/page.tsx`, `dealer-dashboard.css`
- `src/app/dealer/(portal)/credit/page.tsx`, `dealer-credit.css`
- `src/app/dealer/(portal)/orders/[id]/page.tsx`
- `src/components/dealer/amendment-notice.tsx`, `pay-pfi-panel.tsx/.css`, `order-tracking.css`
- `src/lib/dealer/pay-pfi.ts` (+ test), `nav.ts` (+ test)
- `docs/phase-2b-completion-report.md`, `docs/local-wip-changelog.md`

## K. Test results

- Passed: `pay-pfi.test.ts`, `dealer-scope.test.ts`, `display.test.ts`, `financial-settlement.test.ts`, `settlement-credit.test.ts`, `nav.test.ts`
- Pre-existing tsc noise (odooNote, amendment `force` opt) unrelated to 2B surfaces
- Browser visual capture against mockups: **pending dealer login in this environment** — compare locally after hard refresh

## L. Visual verification

Compare after hard refresh:

1. Dealer dashboard upper + lower (before/after Credit card)
2. `/dealer/credit`
3. Dealer order detail (settlement + amendment)
4. Pay PFI modal (full PFI + credit block)

## M. Remaining blockers

1. Scenario B / allocate depends on Odoo ledger reservation ACL (Gate 0) and live partner balances
2. Surplus visibility still depends on Odoo releasing SO-linked prepayment after amendment
3. Phase 2A+2B still unpushed; Neon migrations must run before prod
4. Automated browser screenshots blocked without dealer session in agent browser
