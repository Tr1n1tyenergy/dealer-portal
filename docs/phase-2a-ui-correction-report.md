# Phase 2A UI correction — Customer Credit pages

**Date:** 2026-12-15  
**Branch:** `feature/phase-2a-customer-credit` (local WIP)

## Structural changes

### Customer Credit Management (Image 03)
- Shared staff hero plate (`.so-hero`) — same canopy crop as Messages/Orders; no RETAIL · FINANCE eyebrow.
- Five icon KPI cards overlapping the hero: Total Customer Credit, Available Credit, Allocated Credit, Advance Payments (Phase 3 muted text), Dealers with Credit.
- Single white shell: yellow tabs, search + dealer/status filters, refresh + Sync from Odoo + last sync stamp, dense table, pagination (5 / page).

### Individual Customer Credit Details (Image 06)
- Fixed hero title **Customer Credit Details** (dealer identity moved into the white shell).
- Identity row with building icon, status pill, short Odoo code · station, Refresh from Odoo.
- Four icon KPIs; yellow tabs: Overview / Transactions / Payment History / Credit-Funded Orders.
- Overview: ~66/34 two-column layout — Credit Information + Utilization | Credit Verification panel.

## Visual corrections
- Trinity Blue `#3551A5` / Yellow `#FFCC00`; green Available icons; blue-tinted table headers; compact rows and View Details → buttons.
- Shared staff header/nav unchanged (Customer Credit remains the active top-nav item).

## Financial presentation (integrity)
- Unmapped / unavailable balances render as **—**, not `KES 0.00`.
- Available / Allocated / Dealers-with-credit KPIs = verified + last-known stale (banner when stale included).
- Confirm Payment / allocate still live-refresh from Odoo before committing C; failed refresh preserves last-known as STALE.
- Raw `__export__.res_partner_…` codes shortened to `#partnerId` (full id in tooltip).

## Functionality preserved
- Odoo sync / refresh, verification snapshots, allocations, surplus paths, settlement, booking eligibility, Phase 1 amendment — unchanged.
- No Record Payment / Adjust Credit / New Order / standalone advance payments / HOD auto-approve.

## Deliberate mockup deviations
- No lending “Credit Limit / Outstanding Balance / Aging buckets / Credit Terms” — replaced with prepaid Total / Allocated / Available / Verification.
- Advance Payments KPI/tab remain Phase 3 unavailable (same structure, disabled).
- Top nav keeps Customer Credit active (mockups still showed Orders).

## Verification
- Unit: `src/lib/credit/display.test.ts` (money / Odoo code presentation).
- Browser screenshots: staff login required in this environment; compare locally after hard refresh against Images 03 and 06.

## Files
- `src/app/intelligence/retail/(home)/customer-credit/page.tsx`
- `src/app/intelligence/retail/(home)/customer-credit/[dealerOrgId]/page.tsx`
- `src/app/intelligence/retail/staff-customer-credit.css`
- `src/components/staff/customer-credit-filters.tsx`
- `src/lib/credit/display.ts` (+ test)
- `src/lib/credit/service.ts` (aggregates, dealer filter, recent txns, credit-funded orders)
