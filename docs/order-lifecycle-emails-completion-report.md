# Order lifecycle email notifications — completion report

**Date:** 2026-12-09  
**Scope:** Durable outbox for every production order milestone; all ACTIVE INTERNAL + order dealer org; Resend via existing `sendEmail`; cron drain.

---

## A. What shipped

| Area | Deliverable |
|------|-------------|
| Schema | `OrderLifecycleEvent` + `OrderNotificationDelivery` (`prisma/migrations/20261209150000_order_lifecycle_notifications/`) |
| Central API | `src/lib/orders/lifecycle-notify/` — emit, recipients, templates, drain, snapshot, event map |
| Emitters | `recordTransition`, `submitDealerOrder`, `submitPayment`, payment review, `releaseTruckToStation`, stock receipt |
| Legacy | SPE-only `notifySalesOfPayment` → no-op; status notify → thin compat → outbox |
| Retry | `after()` drain + `vercel.json` cron `*/2 * * * *` → `GET/POST /api/internal/order-notifications/drain` (`CRON_SECRET`) |
| Tests | Unit matrix + DB suite (requires `*_test` DATABASE_URL) |
| Docs | This report; `.env.example` `CRON_SECRET`; `docs/local-wip-changelog.md` |

---

## B. Event coverage matrix

| Event | Emitter / path | Template | Test |
|-------|----------------|----------|------|
| ORDER_SUBMITTED | `submitDealerOrder` | yes | unit + db |
| ODOO_SYNC_PENDING | `recordTransition` / sync | yes | unit map |
| QUOTATION_READY | sync → status | yes | unit + db chain |
| ODOO_SYNC_FAILED | sync → status | yes | unit + db (#11) |
| PFI_PENDING / PFI_ISSUED / AWAITING_PAYMENT | generatePfi / status | yes | unit + db |
| PAYMENT_CONFIRMATION_SUBMITTED | `submitPayment` (every instalment) | yes | unit + db (#3) |
| PAYMENT_SUBMITTED / PAYMENT_VERIFICATION | status hops | yes | unit map |
| PAYMENT_CONFIRMED / PAYMENT_REJECTED | review (payment-scoped) | yes | unit subjects |
| ORDER_PARTIALLY_FUNDED | review → `AWAITING_PAYMENT` | yes | unit |
| ORDER_FULLY_FUNDED | status → `PAYMENT_CONFIRMED` | yes | unit map |
| ORDER_BOOKED / WAITING_KRA_INVOICE / KRA_INVOICE_RECEIVED / DEPOT_DOCS_RECEIVED | booking advance | yes | db (#4) |
| LOADING / LOADED / DISPATCHED / IN_TRANSIT | depot / release | yes | unit + db (#5) |
| TRUCK_RELEASED | `releaseTruckToStation` | yes | db (#5) |
| DELIVERED / CLOSED | depot / stock receipt / close | yes | unit + db |
| Reserved (no prod writer) | CANCELLED / REJECTED / AMENDED / STOCK_EXCEPTION / DELIVERY_EXCEPTION | subjects only | unit reserved |

---

## C. Automated test results

### Unit (`lifecycle-notify.test.ts` + legacy notify tests)

Ran: `node --import tsx --test src/lib/orders/lifecycle-notify/lifecycle-notify.test.ts src/lib/orders/payment-notify.test.ts src/lib/orders/order-status-notify.test.ts`

| Suite | Pass | Fail | Skip |
|-------|------|------|------|
| lifecycle-notify unit (scenarios 1–2, 6–7, 10–12, 15 + map/backoff) | 14 | 0 | 0 |
| payment-notify (legacy HTML) | 4 | 0 | 0 |
| order-status-notify (legacy HTML) | 4 | 0 | 0 |
| **Total** | **22** | **0** | **0** |

### DB (`lifecycle-notify.db.test.ts`, `payment-notify.db.test.ts`)

Requires `DATABASE_URL` ending in `*_test` (via `.env.test.local`). **Not executed in this session** — no local `*_test` Postgres / `.env.test.local` available (Docker daemon down). Suites are wired into `npm run test:db` and will skip cleanly without a test DB.

Plan scenarios covered by DB suite when run: **1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15**. Scenario **13** = existing payment/booking db tests still pass with `RESEND_API_KEY=""` (drain no-ops).

---

## D. Recipient & privacy rules

- One email per recipient (no shared To/CC).
- Recipients: every `ACTIVE` `INTERNAL` with valid email + every `ACTIVE` `DEALER` on `order.dealerOrganizationId`.
- Dedupe by lowercased email; invalid/missing emails → `recipientWarnings` + `ActivityLog` `ORDER_NOTIFY_RECIPIENT_WARNINGS`.
- Staff CTA → `/intelligence/retail/orders/:id`; dealer → `/dealer/orders/:id`.
- Dealers do not receive confirmed/waiting totals or Odoo payment names.

---

## E. Ops / deploy checklist

1. **Migrate** — done 2026-12-09: staging + production applied `20261209150000_order_lifecycle_notifications`.
2. **Env:** `RESEND_API_KEY` + `EMAIL_FROM` already on host (shared); **`CRON_SECRET`** added to Vercel Production + Preview; domain verified.
3. Confirm `vercel.json` cron is active after this branch reaches Production.
4. Smoke: submit a sandbox order; verify outbox rows; confirm Resend accepts messages.
5. **No historical backfill.**

---

## F. Production blockers / caveats

| Blocker | Notes |
|---------|--------|
| ~~Migration not applied~~ | Applied to staging + production Neon on 2026-12-09 |
| Resend domain / SPF-DKIM | Not documented in-repo; inbox delivery depends on provider DNS |
| Plan volume vs Resend rate limits | Fan-out = all internals × milestones; drain is serial with backoff |
| No provider webhooks | `ACCEPTED` = Resend accepted API call ≠ mailbox delivered |
| Controlled send not run here | No claim of production inbox delivery without a gated send |

---

## G. Sign-off

- Implementation matches the attached plan (outbox, emitters, cron, tests, report).
- Plan file was **not** edited.
- Local WIP changelog updated; commit/push only when explicitly requested.
- Ready for staging migrate + controlled Resend smoke after approval.
