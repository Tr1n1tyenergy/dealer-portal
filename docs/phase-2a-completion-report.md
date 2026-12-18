# Phase 2A completion report (§30)

**Date:** 2026-12-15  
**Scope:** Mockups 06, 07, 10 — Customer Credit Management & credit-aware receipting

## Delivered

| Item | Status |
|------|--------|
| Gate 0 Odoo capability note | Done — `docs/phase-2a-odoo-credit-capability.md` |
| Prisma `CreditVerificationSnapshot` / `CustomerCreditTransaction` / `CreditAllocation` | Done |
| Settlement A wiring; booking uses R + committed A | Done |
| `resumeBookingIfNeeded` unified on settlement | Done |
| Customer credit service (verify/sync/allocate/surplus) | Done — `src/lib/credit/` |
| Mockup 06 overview + SPE permissions + nav | Done — `/intelligence/retail/customer-credit` |
| Mockup 07 dealer detail + txn history | Done — `/intelligence/retail/customer-credit/[dealerOrgId]` |
| Amendment surplus audit hook | Done |
| Mockup 10 Confirm Payment + credit check + allocate-then-book | Done |
| Dealer overpay + stop pay when settled / awaiting approval | Done |
| Advance Payments metrics | “Not yet available” (Phase 3) |
| Auto HOD | Not reintroduced |

## Allocation rule (locked)

Allocate only when `R + C ≥ V` (after this receipt projects full funding). Consume `min(C, V − R − A)`. Pending allocations never count toward booking.

## Visual verification

Compare staff UI against mockup references at:

- Customer Credit Management (06)
- Customer Credit Details (07)
- Confirm Payment modal / `/payment` (10)

Responsive: use shared `--tri-*` tokens; wide tables scroll horizontally.

## Regression checklist

- [ ] Phase 1 amendment VALIDATE → SUCCESS
- [ ] PFI generate / Pay PFI partial + overpay
- [ ] Confirm Payment receipts to Odoo; credit fail leaves receipt
- [ ] Booking after R+A ≥ V; no book on C alone
- [ ] Depot invoice timing unchanged
- [ ] Notifications on payment confirm

## Tests

- `src/lib/orders/financial-settlement.test.ts`
- `src/lib/credit/settlement-credit.test.ts`
- `src/lib/dealer/pay-pfi.test.ts`
- `src/lib/permissions/catalog-coverage.test.ts` (customerCredit nav key)

## Non-goals (confirmed out)

Mockups 08–09, 11–15; manual quotation approval UI; credit facilities/limits; early final invoice; parallel booking engine.
