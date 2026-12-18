# Local WIP changelog (unpushed)

**Purpose:** Document local codebase changes that are **not yet pushed** to GitHub (`Tr1n1tyenergy/dealer-portal`).  
**Workflow:** Update this file whenever we change local code. Keep everything on the same local feature commit until we explicitly push.

**Branch:** `feature/phase-2a-customer-credit` (Phase 1 amendment + Phase 2A credit; local WIP only — not on `origin`)  
**Do not push** until the team approves.

---

## How we maintain this

1. After each meaningful local change, add a dated entry below (files + why).
2. Stage the code **and** this changelog together.
3. Until the branch is pushed: **amend** into the single WIP commit (do not create a long chain of tiny commits unless asked).
4. After push/PR: close this WIP section and start a new one only if needed.

---

## Current WIP bundle — Odoo External ID live quotation mapping

**Started:** 2026-10-08 (after production security hardening was already on `main`)  
**Status:** Local only — not on `origin`

### Goal

Move portal → Odoo quotation create from numeric/hardcoded IDs to **Odoo External IDs**, with live JSON-RPC resolving them via `ir.model.data` at call time. Scope is quotation create (PFI/payment/depot remain later).

### Files in this bundle

| Path | Role |
|------|------|
| `src/lib/integrations/odoo/external-ids.ts` | Parse `module.name` External IDs |
| `src/lib/integrations/odoo/external-ids.test.ts` | Unit tests for parser |
| `src/lib/integrations/odoo/quotation-contract.ts` | Warehouse + station + source-location External ID maps |
| `src/lib/integrations/odoo/live-client.ts` | Resolve External IDs; template→variant; quant→location |
| `src/lib/integrations/odoo/fuel-products.json` | Product candidates; confirmed PMSL001 / AGOL001 |
| `src/lib/integrations/odoo/fuel-products.ts` | Candidate helpers + env overrides |
| `src/lib/integrations/odoo/config.ts` | `ir.model.data`, stock warehouse/location/quant models |
| `.env.example` | Document External ID env overrides (placeholders only) |
| `.gitignore` | Keep secret env files ignored (without ignoring `.env.example`) |
| `docs/local-wip-changelog.md` | This file |
| `src/lib/orders/amendment/*` | Staff order amendment eligibility, pricing, durable process |
| `src/lib/orders/financial-settlement.ts` | Reusable V/R/A/C settlement (booking uses R+committed A) |
| `src/lib/credit/*` | Phase 2A verify/sync/allocate/surplus + actions |
| `src/app/intelligence/retail/(home)/customer-credit/**` | Mockups 06/07 staff credit pages |
| `prisma/migrations/20261215120000_customer_credit_phase2a/` | Credit snapshot / txn / allocation tables |
| `docs/phase-2a-odoo-credit-capability.md` | Gate 0 Odoo credit write capability |
| `docs/phase-2a-completion-report.md` | Phase 2A §30 completion report |
| `src/components/staff/order-amendment-panel.tsx` | Edit / review / processing / success modals |
| `src/app/intelligence/retail/order-amendment.css` | Amendment modal styles |
| `src/app/api/orders/[id]/amendment/**` | Amendment process poll + preview APIs |
| `prisma/migrations/20261214111400_order_amendment_phase1/` | version, amendments, PFI revisions |
| `src/lib/orders/lifecycle-notify/*` | Durable order lifecycle email outbox |
| `prisma/migrations/20261209150000_order_lifecycle_notifications/` | `OrderLifecycleEvent` + `OrderNotificationDelivery` |
| `src/app/api/internal/order-notifications/drain/route.ts` | Secured outbox drain (cron / Bearer) |
| `vercel.json` | Cron every 2 minutes for notification drain |
| `docs/order-lifecycle-emails-completion-report.md` | Completion report A–G |
| `scripts/bootstrap-production-dealer.ts` | Gated production DEALER_ADMIN bootstrap |
| `scripts/run-with-production-env.ts` | Allows admin + dealer bootstrap scripts |
| `package.json` | `production:bootstrap:dealer` script |
| `src/components/messaging/*` | TRI Messaging glassy 3-column staff UI |
| `src/app/intelligence/retail/retail-messaging.css` | Staff messaging page hero shell |
| `src/app/dealer/dealer-messaging.css` | Dealer messaging light shell + forecourt hero |
| `src/app/dealer/dealer-support.css` | Dealer Support Centre shell + My Tickets UI |
| `src/lib/support/*` | Ticket service, storage, constants, FAQ data |
| `prisma/migrations/20261107100000_support_tickets/` | Support ticket tables |
| `src/app/dealer/dealer-stock-reporting.css` | Stock Sale Reporting dashboard shell |
| `src/components/dealer/stock-reporting-*.tsx` | SSR dashboard, module shell, waves, stage stubs |
| `src/lib/stock-reporting/*` | Report progress, service, actions, formatting |
| `prisma/migrations/20261109120000_stock_sale_reports/` | StockSaleReport + station pump/tank counts |
| `src/app/dealer/(portal)/stock-reporting/**` | SSR routes (dashboard, records, rtt, stages; history/downloads redirect) |
| `src/lib/stock-reporting/rtt.ts` | RTT create/list/aggregate/correct + draft sync |
| `src/components/dealer/rtt-calibration-page.tsx` | RTT & Truck Calibration UI |
| `prisma/migrations/20261109190000_station_pump_rtt_events/` | `StationPumpRttEvent` + `meterInitialized` |
| `src/components/dealer/wet-stock-form.tsx` | Step 3 wet stock reconciliation UI |
| `src/lib/stock-reporting/wet.ts` / `wet-calc.ts` | Wet save/complete + signed variance engine |
| `prisma/migrations/20261109160000_wet_stock_reconciliation/` | Wet state/resolution + `StockSaleWetAudit` |
| `src/components/dealer/monetary-form.tsx` | Step 4 monetary reconciliation + close shift |
| `src/lib/stock-reporting/monetary.ts` / `monetary-calc.ts` | Expected revenue, collections, close validation |
| `prisma/migrations/20261109170000_stock_sale_monetary/` | Monetary fields + `StockSaleMonetaryAudit` |
| `src/components/dealer/stock-report-submitted.tsx` | Submitted confirmation UI |
| `src/lib/stock-reporting/reference.ts` / `report-pdf.ts` | Report reference + PDF |
| `prisma/migrations/20261109180000_stock_sale_report_reference/` | `reportReference` + equipment snapshot |
| `src/app/api/support/**` | Dealer + staff support APIs |
| `src/app/api/messaging/conversations/[id]/context/route.ts` | Peer + orders + files context |
| `src/app/api/messaging/files/**` | Authorized order/PFI file download |
| `src/styles/responsive-tokens.css` | Site-wide `--tri-*` fluid type/space/gutter/hero caps |
| `.cursor/rules/responsive-tokens.mdc` | Discipline: new UI consumes shared tokens |
| `src/app/intelligence/retail/platform-settings.css` | Platform Settings workspace + `--ps-*` fluid laptop aliases |
| `src/components/staff/platform-settings-client.tsx` | Settings shell + Stations & Pricing + tab routing |
| `src/components/staff/tank-management-panel.tsx` | Tank Management UI + Create/Edit/Delete modals |
| `src/lib/settings/stations-pricing.ts` | Station/tank pricing rows + dealer price formula |
| `src/lib/settings/station-actions.ts` | Add station + inline pricing update + delete |
| `prisma/migrations/20261117140000_station_fuel_prices/` | `StationFuelPrice` table |
| `src/lib/settings/tank-actions.ts` | Create/update/delete tank + auto-naming |
| `src/lib/settings/fleet-trucks.ts` | Fleet truck list + stats helpers |
| `src/lib/settings/truck-actions.ts` | Create/update/status/delete truck + TRK numbering |
| `src/components/staff/fleet-trucks-panel.tsx` | Fleet & Trucks UI + Create/Edit modals |
| `src/components/staff/truck-form-modal.tsx` | Shared Create/Edit Truck modal + compartments |
| `src/lib/settings/truck-compartments.ts` | Compartment allocation + L/m³ display helpers |
| `prisma/migrations/20261117120000_fleet_trucks/` | `FleetTruck` table + status enum |
| `prisma/migrations/20261117180000_fleet_truck_compartments/` | TransportCompany + FleetTruckCompartment |
| `src/lib/settings/activity-present.ts` | Activity module/action/description mapping |
| `src/lib/settings/activity-log-types.ts` | Client-safe activity query/row types |
| `src/lib/settings/activity-logs.ts` | Server-side activity query/stats/export |
| `src/lib/settings/activity-actions.ts` | Activity query + CSV export server actions |
| `src/components/staff/activity-logs-panel.tsx` | Activity Logs UI + detail modal |
| `src/app/intelligence/retail/(home)/users/page.tsx` | Users Management under Staff Portal shell |
| `src/components/retail/retail-users-client.tsx` | Premium Users page (invites, tabs, roles) |
| `src/app/intelligence/retail/retail-users.css` | Light Users design system |
| `src/components/retail/station-multi-select.tsx` | Searchable multi-station invite dropdown |
| `src/components/retail/create-role-modal.tsx` | Create Role modal |
| `src/lib/users/staff-role-templates.ts` | Role catalog + template CRUD |
| `src/lib/users/system-role-defaults.ts` | System role matrix in SystemSetting + user override apply |
| `src/lib/permissions/app-modules.ts` | Five app-module → tab registry |
| `src/components/retail/role-permissions-panel.tsx` | Module selector + access switch + tab matrix |
| `src/app/api/retail/roles/**` | Roles API |
| `prisma/migrations/20261112120000_staff_role_templates/` | `StaffRoleTemplate` table |
| `src/components/dealer/dealer-hero-media.tsx` | Legacy no-op (plate is CSS) |
| `src/app/dealer/dealer-portal-hero.css` | Dealer hero plate = staff pin-point copy |
| `src/components/ui/sign-in-splash.tsx` | Post-sign-in welcome splash (mockup markup) |
| `src/components/ui/sign-in-splash.css` | Dedicated two-column welcome splash styles |
| `src/components/ui/brand-loaders.css` | Portal/orbit loaders only (splash styles removed) |
| `src/components/ui/view-change-loader.tsx` | Route overlay loader + inert lock |
| `src/lib/ui/loader-routes.ts` | Loader kind/labels + `preparingMessage()` for page skeleton |
| `src/lib/depots/catalog.ts` | Operational depot codes/names + ensure/list for invites |
| `src/lib/depots/depot-invite.ts` | Create pending DEPOT_MANAGER + invite token |
| `src/lib/depots/depot-invite.test.ts` | Catalog unit tests |
| `src/lib/users/access-accounts.ts` | Same-email cross-portal access helpers |
| `prisma/migrations/20261201160000_user_email_account_type_unique/` | `User` unique on `(email, accountType)` |
| `src/components/staff/stock-inventory-client.tsx` | Stock & Inventory mockup UI client |
| `src/components/staff/industrial-stock-tank.tsx` | Hybrid photoreal tank bay (shell + liquid overlays) |
| `public/assets2/img/retail/stock-tank-bay-shell.webp` | Empty PMS+AGO tank-bay shell (no liquid/numbers) |
| `src/app/api/retail/depots/route.ts` | Depots for invite picker |
| `src/app/api/retail/invite/depot/route.ts` | Depot Manager invite + email |
| `src/app/depot/activate/page.tsx` | Depot activation password setup |
| `src/lib/users/resend-invite.ts` | Portal paths incl. `/depot/activate` |
| `docs/presentations/trinity-order-process.pdf` | Order-lifecycle presentation PDF |
| `docs/presentations/screenshots/` | Captured localhost + depot-mock slides |
| `docs/presentations/mocks/` + `public/presentations/mocks/` | Depot list/detail/release HTML mocks |
| `scripts/capture-order-process.mjs` | Playwright capture script |
| `scripts/capture-order-process-desktop.mjs` | 1920×1080 Brave desktop capture (no pay/receipt submit) |
| `scripts/capture-order-flow-presentation.mjs` | HD 15-step order-flow capture (no Next badge) |
| `scripts/build-order-flow-docx.py` | Editable Word presentation (1 step/page) |
| `scripts/build-order-flow-pdf.mjs` | Matching PDFKit export of the same 15 steps |
| `docs/presentations/order-process-flow/` | Word + PDF + screenshots for current walkthrough |
| `docs/presentations/order-process-flow/Trinity-Rutiben-Order-Process.docx` | Rutiben 19-step editable Word presentation |
| `docs/presentations/order-process-flow/Trinity-Rutiben-Order-Process.pdf` | Matching Rutiben PDF |
| `scripts/capture-rutiben-order-flow.mjs` | Rutiben live-order HD capture |
| `scripts/capture-rutiben-order-flow-continue.mjs` | Continue capture from created Rutiben order |
| `scripts/build-rutiben-order-flow-docx.py` | Rutiben Word builder |
| `scripts/build-rutiben-order-flow-pdf.mjs` | Rutiben PDF builder |
| `scripts/save-cdp-shot.mjs` | CDP screenshot saver |
| `scripts/build-order-process-pdf.mjs` | PDFKit assembly |

### Mapping captured

**Warehouses (`stock.warehouse` External IDs)**

- LAKE OIL GROUP (NBI) → `__export__.stock_warehouse_138_2263a4fc`
- KPC ELDORET → `__export__.stock_warehouse_141_2be39467`
- KPC NAKURU → `__export__.stock_warehouse_143_2ab4577e`
- KPC KISUMU → `__export__.stock_warehouse_144_1efecfce`

**Stations with External IDs (`account.analytic.account`)**

- Banana, Kambiti, Kiserian, Kitanga, Malaa*, Mariakani*, Migori, Mumias, Nakuru Town, Eldoret Outspan, Sobea  
\*In fulfillment map; not fully wired in dealer registry yet.

**Still missing station External IDs:** Kitale, Ol'Joro-Orok, Greensted, Kisii, Meru-Gaitu, Athiriver, Rimpa, Kabati Kitui, Thome, Maili Tatu, Magumu, Maua Town, Dagoretti.

**Products (confirmed 2026-10-09)**

- PMS → PMSL001 `__export__.product_template_56638_95395aa6`
- AGO → AGOL001 `__export__.product_template_56635_9d243ec3`  
Other product.template candidates kept for reference only.

**Source locations**

- Candidates are `stock.quant` External IDs (not `stock.location`).
- Live client resolves quant → `location_id`.
- Active default per warehouse: PMS LOCAL quant where available.
- Env overrides: `ODOO_SOURCE_LOCATION_*_EXTERNAL_ID`.

### Runtime behaviour notes

- Quotation create still writes `sale.order` fields: partner, sale_type, lines, warehouse, source_location, station_id when known.
- Temporary EPRA unit prices still applied until station pricelists own pricing.
- Dealer order gates (`TRI_LAUNCH_MODE` / mock-in-production) unchanged by this WIP.

### Explicitly out of scope (this WIP)

- PFI PDF download
- Payment / depot / Odoo sync after quotation
- Production push, Vercel deploy, Neon migrations

---

## Entry log

### 2026-12-18 — Make PR #131 mergeable (not merged)
- Merged `origin/main` (#126–#130) into `feature/phase-2a-customer-credit`. Conflicts in `live-client.ts`, `types.ts` and Retail home `page.tsx` kept the branch side: it already carries the no-auto-HOD change and nullable `PaymentRecord.orderId` covers the orderless-payment fixes.
- Build fixes: `advance-payments.ts` (`prefer-const`, failed the Vercel build), `service.ts` review path (narrowed `orderId` inside the transaction), `amendment/process.ts` (dropped unsupported `force` option).
- `tsc`, lint and `next build` pass. 5 unit tests (messaging, station Odoo IDs, depot document access) fail identically on `main`.

### 2026-12-17 — Approve and book ABC DO-2026-000065
- S01563 was HOD-approved, then booking continued. The order is with the depot. Delivery is KPCKS/OUT/00096.

### 2026-12-17 — Book Beekey DO-2026-000055 with the KES 9,110 credit
- MISC/2026/12/0002 credits Beekey Jeyen Ltd KES 9,110 on the debtor account (ref A1687155). That credit, with the KES 2,098,590 already receipted on S01549, covered the order. The order is booked. Delivery is LakeO/OUT/00462. The credit note line stays open until the invoice exists.
- No wallet reservation was posted.

### 2026-12-17 — Auto-book when a receipt plus wallet credit covers the order
- Confirming a short receipt still reserves wallet credit when the two together cover the PFI. The order was left on Awaiting payment, so booking never started. It now moves to Payment confirmed and follows the same booking path as an order covered by wallet credit alone.
- Files: `src/lib/orders/service.ts`, `src/lib/orders/internal-order-actions.ts`, `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`.

### 2026-12-17 — Remove ABC test payment on DO-2026-000065
- Deleted the unconfirmed KES 0.92 manual submission (reference SUIOUIOUIO). No Odoo receipt existed. The order is back to Awaiting payment so the dealer can submit it again.

### 2026-12-17 — Dealer payment-sent confirmation
- The Pay PFI success state is a centered confirmation: amount, reference, where it was paid, and an awaiting-confirmation status. The Done button spans the dialog.
- Those styles travel with the popup markup, because a stale stylesheet was still painting the old green tick.
- Files: `src/components/dealer/pay-pfi-panel.tsx`, `src/components/dealer/pay-pfi-panel.css`.

### 2026-12-17 — Clear ABC demo receivable
- ABC Supplies Limited is a portal test customer. Open test invoices and receipts left a Total Receivable of KES 659,900.86. Those lines were matched, and the leftover was cleared with MISC/2026/12/0001. Total Receivable is now KES 3.10 in ABC’s favour, from the live KES 3.00 advance and the KES 0.10 left on the KES 1.50 receipt. The prepayment wallet was not changed.
- Two unposted draft credit notes, RINV/2026/00050 and RINV/2026/00053, were removed so they cannot be posted later.

### 2026-12-17 — Staff order tracker sits in the middle of its card
- On the staff order page, the progress bar is slightly larger and sits at the vertical center of the tracking card, with the circles still on one line.
- Files: `src/app/intelligence/retail/staff-orders.css`.

### 2026-12-17 — Apply a delivered order's receipt to its invoice
- After depot documents are sent, the portal matches the order's receipts to the invoice and consumes that amount from the prepayment wallet. A second call does not match or consume again.
- Files: `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`, `src/lib/integrations/odoo/client.ts`, `src/lib/orders/invoice-settlement.ts`, `src/lib/orders/wallet-consumption.ts`, `src/lib/orders/kpc-delivery.ts`.

### 2026-12-17 — Production Retail still crashed on a null order id
- The first guard never ran. Prisma throws while reading a payment whose order id is null, because the live client still treats that field as required (P2032, ref 4124373111).
- A `not: null` filter is also rejected by that client. Hotfix merged as PR 129. Retail home now reads those payments with SQL that joins the order, so a payment with no order is never loaded. The local feed still shows those advances.
- Files on main: `src/app/intelligence/retail/(home)/page.tsx`.

### 2026-12-17 — Production Retail crash hotfix
- Production Retail crashed because a confirmed payment had no order and the live home page still read the dealer from that order. Hotfix is merged as PR 127. The local feed already names the dealer and the advance instead.
- Files on main: `src/app/intelligence/retail/(home)/page.tsx`, `src/lib/orders/service.ts`.

### 2026-12-16 — Staff home no longer crashes on advance receipts
- A confirmed advance has no order. The staff home activity feed names the dealer and the advance instead of reading a missing order.
- Payment review notes also skip a missing order instead of throwing.
- Files: `src/app/intelligence/retail/(home)/page.tsx`, `src/lib/retail/staff-home.ts`, `src/lib/orders/service.ts`.

### 2026-12-16 — Order status bars sit on one line
- Circles on order trackers share one horizontal line, and each connector meets the circle at that same height.
- Files: `staff-orders.css`, `order-tracking.css`, `dealer-dashboard.css`, `depot-order-detail.css`, `depot-orders.css`.

### 2026-12-16 — Removed the Credit Transactions tab
- Customer Credit Management now has Dealer Credit Overview and Advance Payments only. An old transactions link opens the dealer list.
- Files: `customer-credit/page.tsx`, `src/lib/credit/service.ts`.

### 2026-12-16 — Customer Credit pager has more room
- The dealer list footer has more padding, and the page numbers sit further apart.
- Files: `staff-customer-credit.css`, `advance-payments-panel.tsx`.

### 2026-12-16 — Sync from Odoo shows a loading state
- The Customer Credit “Sync from Odoo” button spins and reads “Syncing…” until the Odoo sync finishes. It cannot be submitted again while that is running.
- Files: `src/components/staff/sync-from-odoo-button.tsx`, `customer-credit/page.tsx`, `staff-customer-credit.css`.

### 2026-12-16 — Staff home Needs Action includes advance payments
- Pending standalone advances appear in Needs Action next to order payment confirmations, newest first.
- Review opens that advance’s receipt page directly.
- Files: `src/lib/retail/staff-home.ts`, `src/app/intelligence/retail/(home)/page.tsx`.

### 2026-12-16 — Phase 3 standalone advance payments
- Dealers can submit a standalone advance from the dashboard and credit history through the same Pay PFI shell (Make Credit Payment). Submission stays pending and does not post in Odoo or increase available credit.
- Staff review order payments and advances on the shared full-page Payment Review & Accounting Receipt screen. Order review keeps the four summary cards. Advance review shows only the payment amount and posts with no sale order.
- Advance Payments is a tab on Customer Credit Management. The same bank reference cannot be receipted on both an order payment and an advance.
- Pay PFI full-order banner background is Trinity blue #3551A5. The amount and Breakdown stay yellow.
- Files: `advance-payments.ts`, `advance-actions.ts`, `standalone-prepayment.ts`, `payment-review-editor.tsx`, `pay-pfi-panel.tsx`, customer-credit and dealer credit/dashboard pages, `prisma/migrations/20261216190000_advance_payments`.

### 2026-12-16 — Removed ABC order DO-2026-000053
- Deleted portal order DO-2026-000053 and its documents, payments, and credit history.
- Cancelled and removed Odoo sale order S01545 and delivery KPCKS/OUT/00092, which released the reserved 700 L PMS and 700 L AGO. Removed test receipt PEQT/2026/01072. ABC prepayment balance is 0.

### 2026-12-16 — Order page documents and settlement layout
- Document rows are one line again: title and badge on the left, Download or View on the right. Amendment details stays under the PFI badge.
- Payment figures use a label line and an amount line. The settlement percentage stays on the right of the progress heading.
- Files: `orders/[id]/page.tsx`, `order-tracking.css`.

### 2026-12-16 — Dashboard credit card stays in the mockup layout
- The card was collapsing to one column in the right-hand dashboard slot, so the payment button, stats, and activity rows stacked.
- Balance stays beside Make Credit Payment, the three stats stay in a row, and each activity title sits above its amount.
- File: `dealer-dashboard.css`.

### 2026-12-16 — Order page: PFI row and settlement card styling
- Amendment details sat inside the document grid, so the PFI title, badge, and View action collided. The row is now its own line, with the disclosure underneath.
- Payment & Credit Summary cards stack each label above its amount, and the settlement percentage sits on the right of the progress heading.
- Files: `orders/[id]/page.tsx`, `order-tracking.css`.

### 2026-12-16 — Dealer dashboard credit card: totals and recent activity
- Customer Credit & Payments now matches the updated card: balance beside the disabled Make Credit Payment button, three live totals, and recent payment plus credit-allocation activity.
- Totals exclude rejected payments. Make Credit Payment stays disabled. See all, history, and activity links go to `/dealer/credit`.
- Files: `dashboard/page.tsx`, `dealer-dashboard.css`, `lib/credit/dealer-scope.ts`.

### 2026-12-16 — Dealer order tracking: restore layout around credit summary
- Payment & Credit Summary and the amendment banner had been inserted above Current Order Status, so the tracker’s hero overlap landed on the summary instead of the hero.
- Status tracker is first again (hero overlap unchanged). Amendment banner removed; before/after history stays on the revised PFI row and reads the stored `pms` / `ago` / `total` snapshot. Documents sits beside Order Details. Summary is full width at the bottom, with horizontal financial cards, settlement progress, and collapsed payment transactions.
- Files: `orders/[id]/page.tsx`, `order-tracking.css`, `amendment-notice.tsx`.

### 2026-12-16 — Dealer dashboard: restore two-column grid + credit card
- Lower dashboard was full-width stacks (Fuel, Orders, Prices, Credit, Messages) after the credit card was inserted as a second flex column.
- Restored the production 1.45fr / 1fr grid: Fuel beside Today’s Prices; Orders and Messages stacked on the left; Customer Credit & Payments spans the right column beside both.
- Credit card uses the shared card chrome, a warm balance panel, disabled Make Credit Payment (Coming soon), and View Payment History → `/dealer/credit`. Live balance is unchanged.
- Files: `dashboard/page.tsx`, `dealer-dashboard.css`, `fuel-ordered-panel.tsx`.

### 2026-12-15 — Phase 2B Dealer Credit Visibility (Mockups 11/13/14/15)
- Dealer-scoped credit reads (`dealer-scope.ts`); `evaluateOrderCreditSettlement` after PFI for Scenario B; AWAITING_PAYMENT→PAYMENT_CONFIRMED when credit alone funds.
- Dashboard: Credit & Payments card under Today’s Prices (preserve Images 01–02 layout); link to `/dealer/credit`.
- New Credit & Payment History page (Mockup 13); Make Credit Payment Coming soon.
- Order page: amendment banner + Payment & Credit Summary from `settlementForOrder`.
- Pay PFI: Full PFI Order Value primary; Available Customer Credit block; Amount actually paid editable.
- Files: `lib/credit/dealer-scope.ts`, `lib/credit/service.ts`, `dealer/dashboard`, `dealer/credit`, `orders/[id]`, `pay-pfi-*`, `dealer-credit.css`, tests, `docs/phase-2b-completion-report.md`.

### 2026-12-15 — Customer Credit Sync from Odoo: batch + parallel
- Sync-all was N sequential Odoo partner reads (~1 RTT each) — felt very slow on ~20 dealers.
- One batched `res.partner` read for all mapped partners + parallel Neon snapshot upserts (concurrency 8).
- Files: `credit/service.ts`, `odoo/live-client.ts`, `odoo/client.ts`, `odoo/types.ts`.

### 2026-12-15 — Customer Credit toolbar align + premium table
- Search / dealer / status filters top-aligned with Sync from Odoo; removed redundant circular refresh.
- Dealer credit table: inset rounded wrap, gradient header, zebra + hover, refined status/actions.
- Files: `customer-credit/page.tsx`, `staff-customer-credit.css`.

### 2026-12-15 — Customer Credit: drop stale KPI banner
- Removed hero-overlapping “last-known stale” notice (Status pills + KPI hints already cover it; allocate live-refreshes).
- KPIs sit directly on the shared hero overlap; rare partner-share alert moved into the white shell.
- Files: `customer-credit/page.tsx`, `staff-customer-credit.css`.

### 2026-12-15 — Customer Credit hero matches shared staff plate
- Drop compact `.scc-hero` overrides; overview + detail use canonical `.so-hero` (same height, padding, `background-position: 42% 30%` canopy crop as Messages/Orders).
- KPI wrap overlap aligned to Messages (`-3.5rem` / `-2.5rem` mobile).
- Files: `staff-customer-credit.css`, both `customer-credit` pages.

### 2026-12-15 — Customer Credit overview: stale KPIs + failed sync preserve
- Available / Dealers-with-credit KPIs include last-known stale (not verified-only zeros); alert clarifies allocate still live-refreshes.
- Stale window 15m → 2h for overview aging; failed Odoo refresh preserves last-known balances as STALE (no wipe to 0).
- Stronger KPI card chrome / grid selectors so summary strip reads as cards on the hero.
- Files: `credit/service.ts`, `customer-credit/page.tsx`, `staff-customer-credit.css`.

### 2026-12-15 — Phase 2A Customer Credit UI correction (mockups 03 / 06)
- Rebuild overview + detail pages: compact hero, icon KPI cards, single white shell, yellow tabs, dense table/pagination, two-column detail overview.
- Presentation: unverified balances show — (not KES 0.00); aggregates split verified available vs last-known total; human-readable Odoo codes.
- Files: `customer-credit/page.tsx`, `customer-credit/[dealerOrgId]/page.tsx`, `staff-customer-credit.css`, `customer-credit-filters.tsx`, `credit/display.ts`, `credit/service.ts`.

### 2026-12-15 — Order Tracking / Staff Actions compact height
- Shrink top-row cards ~45–50%: tighter heads, Edit Order copy/padding, Book order without long blurb.
- Compact HOD gate (inline quotation · status + one-line instruction); compact Retry booking button.
- Staff detail tracker note shows “Awaiting HOD approval” when fulfillment error is HOD gate (UI only).
- Files: `staff-orders.css`, `order-amendment.css`, `staff-order-actions.tsx`, `order-amendment-panel.tsx`, orders `[id]/page.tsx`.

### 2026-12-15 — Staff nav fit flash + HOD booking gate UI
- FitNav: cache last fit, ignore zero-width measures, shrink immediately / expand after debounce; `scrollbar-gutter: stable` so skeleton loads don’t widen the header and flash every tab.
- Book order: HOD / quotation-approval failures render as a structured gold gate callout (quotation + status + next step) with Retry booking — not raw red prose.
- Files: `staff-portal-shell.tsx`, `staff-portal.css`, `staff-order-actions.tsx`, `staff-orders.css`, orders detail page, `booking-blocker.ts` (+ test).

### 2026-12-15 — Litre quantity fields: allow clearing zero
- Controlled whole-litre inputs show blank for 0 (`litresFieldDisplay`) so erase/replace works (no stuck `0` → `0751`).
- Applied on staff Edit Order, dealer place-order, and staff stock-intelligence numeric targets.
- Files: `order-input.ts` (+ test), `order-amendment-panel.tsx`, `place-order-form.tsx`, `staff-stock-intelligence.tsx`.

### 2026-12-15 — Edit Order: live funded mix + instant over-receipt warn
- Partial payment opens revised PMS/AGO at max funded mix (not original unpaid litres).
- Top stats (current mix / order value / credit) and revised card totals update instantly as litres are typed (client `amendedPfiTotals`, same idea as dealer place-order).
- With receipted funds, revised V is always capped to R (no checkbox) — over-receipt red notice + Review disabled live while editing.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-15 — Payment-aware Edit Order (fit to amount paid)
- When receipted funds exist: banner + “Fit quantities to amount paid” + optional cap so revised V ≤ R; projected surplus → customer credit on edit/review.
- Helper `fit-to-paid.ts` scales PMS/AGO to receipted total without exceeding it.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`, `fit-to-paid.ts`, order detail props.

### 2026-12-15 — Confirm Payment credit-check notice polish
- Odoo Credit Check: header + status badge; five metrics on one row (Available / Reserved / Allocated / Outstanding / To allocate); no wrap (horizontal scroll on narrow viewports).
- Files: `payment-review-editor.tsx`, `staff-payment-confirm.css`.

### 2026-12-15 — Phase 2A Customer Credit (Mockups 06 / 07 / 10)
- Gate 0 Odoo capability note; Prisma credit snapshot / txn / allocation models + migration.
- Credit service: verify/sync, surplus audit, ledger reservation allocate; settlement A; booking via R+A.
- Staff Customer Credit overview + detail pages, SPE `customerCredit` permissions, FitNav item.
- Confirm Payment modal + credit check on `/payment`; post-receipt allocate-then-book (receipt kept if credit fails).
- Dealer overpay allowed (capped); hide Pay when settled or awaiting quotation approval.
- Files: `src/lib/credit/*`, `financial-settlement.ts`, `live-client.ts`, `internal-order-actions.ts`, `amendment/process.ts`, customer-credit pages/CSS, `payment-review-editor.tsx`, `confirm-payment-modal.tsx`, `staff-order-actions.tsx`, `pay-pfi.ts` / panel, `app-modules.ts`, `permissions.ts`, `docs/phase-2a-*.md`, Prisma migration `20261215120000_customer_credit_phase2a`.

### 2026-12-14 — Review Amendment modal premium mockup polish
- Comparison table with header strip + green change pills; Total Quantity row.
- Payment card: gold rows for revised value / amount required; green increase; eligible funds.
- Summary as labeled rows (driver, warehouse, reason, requested by, date/time).
- Eligibility alert with circular mark; confirm note + Confirm CTA polish; Order Reference chip on review.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`, order detail page.

### 2026-12-15 — Amendment confirm crash / Load failed hardening
- Root cause: Turbopack memory restart mid-VALIDATE + unhandled Safari `Load failed` fetch rejections crashed the page.
- Confirm returns processId faster (no Odoo driver fetch in submit); POST kicks run without awaiting full pipeline.
- Poll/kick fetches catch network errors; no mid-submit revalidate/live refresh; stale RUNNING reclaim 3m.
- Files: `order-amendment-panel.tsx`, `amendment/process.ts`, `amendment/route.ts`, `actions.ts`.

### 2026-12-14 — Amend warehouse on PFI + Validate step continuity
- PFI Source Location now uses the order depot warehouse (not only station map) — Lake Oil amends show `LakeO/Stock`.
- Booking stock check uses order depot warehouse after amend.
- Processing: Validate stays running from Confirm until first stage payload (no stop/start flash).
- Verified Odoo SO S01545 already had Lake Oil warehouse + source location; TRI depot was correct.
- Files: `pfi-document.ts`, `service.ts`, `order-amendment-panel.tsx`.

### 2026-12-14 — Amend unpaid balance → Awaiting payment (not exception)
- After amendment, underfunded/unpaid orders stay `AWAITING_PAYMENT` instead of `PAYMENT_EXCEPTION` (“Needs attention”).
- Healed local `DO-2026-000053` if it was stuck on exception.
- Files: `amendment/process.ts`.

### 2026-12-14 — Processing + success amendment modals match mockups
- Confirm switches to Processing UI immediately (no silent wait on Review).
- Processing: meta chips, rich step list + status pills, live summary/funding, progress bar.
- Success: navy hero check header, meta chips, change table, funding shortfall, docs pills, next-status box.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Review finance values stay on one line
- Slightly smaller number/label type in comparison + payment cards; `white-space: nowrap` on finance amounts.
- Files: `order-amendment.css`.

### 2026-12-14 — Review comparison + payment cards match mockup
- Comparison: card header mark, row icons (fuel/layers/warehouse/coins), yellow revised pills, green change pills.
- Payment: Original → Increase → Receipted → Credit → Eligible (blue) → Revised/Additional (gold).
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Review Amendment modal premium polish
- Matched mockup: wider review dialog, Order Reference + stacked Current Status badge, icon wells on meta chips.
- True 2×2 card grid; comparison headers Current/Revised (Original/Amendment); green change pills; dual gold finance rows.
- Eligibility alert, confirm note, Confirm CTA elevation.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Edit Order: Review step + overlay scroll fix
- Review Amendment advances to Review & Confirm when reason is filled (focuses reason if missing).
- Fixed backdrop: body scroll lock + fixed dim layer (stops “more blue while scrolling”).
- Review layout closer to mockup (comparison, payment, eligibility, confirm note).
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Edit Order: loading warehouse override
- Staff can change loading warehouse on amend (e.g. KPC Nakuru → Lake Oil).
- Writes Odoo `warehouse_id` + `source_location_id`, sets portal `depotId` so booking/depot stage follow the new terminal; stock check uses the selected warehouse.
- Files: `order-amendment-panel.tsx`, `amendment/process.ts`, `live-client.ts` `updateDraftQuotation`, `warehouse-stock.ts`, order detail page.

### 2026-12-14 — Ops: delete ABC DO-052 / S01544
- Portal `DO-2026-000052` (AWAITING_PAYMENT, PFI only) deleted.
- Odoo draft quotation `S01544` (`hod_approved`) cancelled + unlinked. No pickings, invoices, payments, or stock moves — nothing to restore.

### 2026-12-14 — Edit Order modal: brand colors + locked amend state
- TRI tokens (`#3551A5` / `#0A235B` / `#FFCC00`) across Edit Order modal blues/golds.
- Locked quotation: navy/gold “Editing locked” banner; all fields read-only/disabled via fieldset.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Edit Order modal matched to Mockup 02
- Navy header bar with icon mark + white title/subtitle; meta chips (Dealer/Station/Date) + gold status pill.
- Current/Revised cards, Driver Assignment readonly row, reason + impact info banner, Cancel / Review Amendment gold CTA.
- Files: `order-amendment-panel.tsx`, `order-amendment.css`.

### 2026-12-14 — Staff Payment Summary: single-row mockup layout
- Restyled Payment Summary from a wrapping 2×3 grid to one 6-column row with vertical dividers (Order Total, Receipted, Pending, Available Credit, Total Eligible Funds, Funding Shortfall).
- Matched eligibility banner to mockup (info chip + bold lead). Soft horizontal scroll on narrow widths.
- Files: `orders/[id]/page.tsx`, `staff-orders.css`, `order-amendment.css`.

### 2026-12-14 — Phase 1: Staff order amendment + draft quotations (no auto HOD)
- **Decisions:** 1A credit probe + order-local booking; 2A frozen Neon `unitPriceExVat`; 3 remove auto HOD approval on create and from booking loop.
- **Odoo probe:** `sale.order.line` qty/price writable; partner fields `prepayment_available_balance` / `prepayment_reserved_balance` readable; `credit.prepayment.ledger` has reservation/consumption types but **no production usage** and no verified TRI allocate API → cross-order C **not** used for booking; UI shows verified prepayment balance or Unable to verify.
- **Create path:** `createQuotation` no longer calls `approveFuelQuotation` (kept for future manual approval). `advanceFuelOrder` throws `QuotationApprovalRequiredError` on draft/pending_hod instead of auto-approving.
- **Schema:** `DealerOrder.version`; `OrderAmendment`; `OrderAmendmentProcess`; `ProFormaInvoice.revision` + `ProFormaInvoiceRevision`; `PaymentRecord.dealerOrganizationId` (future advance payments). Migration `20261214111400_order_amendment_phase1` applied to prod Neon.
- **Services:** `financial-settlement.ts`; `amendment/*` (eligibility, pricing, durable process); `updateDraftQuotation` / `getPartnerPrepaymentCredit` on Odoo client; PFI regenerate with archive.
- **UI:** Staff order payment summary + credit + amendment history; Edit Order → review → processing → success modals (`order-amendment-panel.tsx`, `order-amendment.css`); APIs `/api/orders/[id]/amendment` (+ preview).
- **Ops limit:** New fully paid orders stay funded until HOD approves quotation in Odoo (or future TRI manual approval); then existing `resumeBookingIfNeeded` books.
- **Tests:** settlement, frozen pricing, no-HOD source guards; `tsc --noEmit` clean.

### 2026-12-14 — Ops: delete orphan Odoo quotation S01540
- S01540 (Ninas/Sobea, 5,000 L AGO, KSh 1,101,600) was a draft created manually by Evan Otiato with `origin=quotation:DO-2026-000040`; no portal `DealerOrder` linked (DO-040 already uses S01523; live Sobea order is DO-050 → S01541).
- Cancelled + unlinked in Odoo; no pickings/invoices. Portal unchanged.

### 2026-12-14 — Ops: delete ABC DO-048 / DO-049 + restore Kisumu stock
- Both orders were on **KPC Kisumu** (not Lake Oil) after the abc-station remap.
- **DO-048 / S01535:** done OUT `KPCKS/OUT/00091` (1000/1000) minus variance IN `KPCKS/IN/00032` (12/12) → restored net **+988 AGO / +988 PMS** via `KPCKS/IN/00033`. Cancelled invoice `INV/2026/3001`, SO `S01535`, payment `PEQT/2026/01063`.
- **DO-049 / S01537:** draft quotation only — cancelled + unlinked; no stock move.
- Portal: deleted both dealer orders (no ABC orders remain).

### 2026-12-14 — Dealer submit no longer blocked by warehouse stock
- Dealers (e.g. Sobea) were failing Place Order with “Insufficient available stock… at KPC NAKURU” before submit.
- Stock availability is enforced only at booking (`bookClaimedOrder`); dealer `submitDealerOrder` no longer calls `assertFuelAvailableForDealerOrder`.
- File: `src/lib/orders/service.ts`.

### 2026-12-11 — ABC demo station loads at KPC Kisumu
- Remapped portal station `abc-station` from `LAKE_OIL_NRB` → `KPC_KISUMU` so new ABC Supplies demo orders book/assign to the Kisumu depot (for Geoffrey’s KPC flow demos).
- File: `src/lib/integrations/odoo/quotation-contract.ts`.

### 2026-12-11 — Depot switch no longer 404s on order detail
- Switching depot while on `/depot/orders/[id]` called `router.refresh()` on the same URL; the new active depot failed `canActOnDepotOrder` → Next `notFound()` 404 until navigate away.
- Fix: after a successful `/api/depot/active` switch, `router.replace("/depot/dashboard")` then refresh.
- File: `src/components/depot/depot-portal-shell.tsx`.

### 2026-12-11 — DO-038 missing gate pass after eTIMS recovery
- **Cause:** Stuck KPC recovery completed invoice/eTIMS and marked the process DONE without persisting the gate-pass PDF (Odoo picking was already `done`; portal doc row never written).
- **Ops:** Rendered `delivery_report.gate_pass_report` for `KPCED/OUT/00038` and attached `Gate-pass-S01521.pdf` on DO-038.
- **Code:** After KPC PUBLISH, backfill gate pass via `fetchGatePassPdf` if missing; refuse COMPLETED without a gate-pass doc.
- Files: `kpc-delivery.ts`, `live-client.ts`, `odoo/types.ts`, `odoo/client.ts`.

### 2026-12-11 — Fix stuck KPC delivery + double OUT / eTIMS qty mismatch
- **Symptom:** Depot Confirm & Submit hung on “Updating delivery in Odoo…” (DO-038 / S01521). Booking had also created two Ready OUTs; eTIMS then rejected duplicate invoices.
- **Root causes:** (1) KPC worker was fire-and-forget (`after` + `void`) and died mid-RPC leaving `RUNNING`/`UPDATE_ODOO`; (2) `advanceFuelOrder` could confirm Allocation Matrix twice when `state` flipped but `approval_status` stayed `hod_approved`.
- **Fix:** Await `runDeliveryProcess` in the depot submit action (`maxDuration=300`); poll GET resumes stale workers; never confirm Allocation Matrix twice; cancel sibling OUTs before KPC validate; cancel extra posted invoices before eTIMS.
- **Ops (DO-038):** Cancelled `KPCED/OUT/00037`, completed `00038`, cancelled dup `INV/2026/2998`, eTIMS on `INV/2026/2999` → `101272` / receipt `40502`; portal `LOADING` + process `COMPLETED`.
- Files: `live-client.ts`, `kpc-delivery.ts`, `depot/.../orders/[id]/page.tsx`, `api/orders/[id]/delivery-process/route.ts`.

### 2026-12-11 — Depot activate: no more empty email “—” / dead double-invite links
- Cause: activate UI only painted email on successful lookup (bad links → “—”); re-inviting a PENDING depot manager deleted prior unused tokens so the first email died.
- Fix: surface API error + disable submit until email resolves; keep prior unused invites when re-inviting PENDING; retire sibling unused invites on successful activate.
- Ops: resent invite for `ronragira@trinityenergyltd.com`.
- Files: `activate-password-form.tsx`, `depot-invite.ts`, `api/auth/activate/route.ts`, this changelog.

### 2026-12-11 — Ops: remove amwaura DEPOT access (all depots)
- Deleted DEPOT_MANAGER user `amwaura@trinityenergyltd.com` (Andrew) and all four `DepotMembership` rows (KPC Nakuru/Eldoret/Kisumu + Lake Oil).
- Left DEALER account for that email untouched. All operational depots now have no live manager — ready for real depot invites.

### 2026-12-11 — Fix booking crash: invalid stock.move reserved_availability
- After Confirm & Receipt, background book for DO-038 failed: `Invalid field 'reserved_availability' on model 'stock.move'` (Trinity Odoo 17).
- `getSaleOrderReservedFuelLitres` now reads move `availability` / demand qty instead.
- Files: `live-client.ts`, this changelog.

### 2026-12-11 — Staff receipt: Equity + KCB journal switch restored
- Dealers stay Equity-only on Pay PFI (`PFI_BANK_ACCOUNTS`).
- Staff Confirm & Receipt Journal dropdown again lists Equity and KCB via `knownPfiBankAccounts()` in `receiptJournals()`.
- Files: `receipt-preview.ts`, `receipt-preview.test.ts`, this changelog.

### 2026-12-10 — Ops: delete ABC DO-046 / S01532 + restore Lake Oil stock
- Portal: deleted completed `DO-2026-000046` (only ABC order; 1000 L PMS + 1000 L AGO).
- Stock: `LakeO/IN/00081` (+1000 AGO, +1000 PMS → `LakeO/Stock`, no eTIMS). Available rose accordingly.
- Odoo: cancelled invoice `INV/2026/2997` locally; SO `S01532` / `LakeO/OUT/00452` remain (Done delivery blocks cancel/unlink, same as prior ABC cleanups).
- Prepayment `PEQT/2026/01062` left as posted if draft/cancel refused by Odoo.

### 2026-12-10 — Restore event-driven splash (no post-login skeleton flash)
- **Cause of flash:** Local 4s splash hard-cap + 8s overlay cancel (added during depot hang work) dismissed Andrew while RSC was still pending → `ViewChangeLoader` briefly showed “Preparing your dashboard…”. Prod never timed out early, so no flash.
- **Fix:** Removed those timers. Splash again leaves only on navigation-store readiness (or click/Escape). Kept depot layout speedups (cached non-blocking `resolveActorDepot`, parallel unread cap).
- **Files:** `sign-in-splash.tsx`, `view-change-loader.tsx`, `catalog.ts`, `depot/(portal)/layout.tsx`, this changelog.

### 2026-12-10 — Fix depot login stuck on splash / “Preparing your depot board”
- **Symptom:** Long Andrew welcome splash, then skeleton stuck on “Preparing your depot board…”.
- **Cause:** Depot layout blocked the whole portal (splash waits on layout+page) on `ensureOperationalDepots` + heavy `unreadMessageCount` before the shell could paint.
- **Fix:** `resolveActorDepot` is React-cached and does not await ensure when the depot row already exists (remap in background); layout loads depot/memberships/unread in parallel with a 750ms unread cap.
- **Files:** `catalog.ts`, `depot/(portal)/layout.tsx`, this changelog.

### 2026-12-10 — Speed: dealer submit / payment / finance receipt+book
- **Why slow:** Order submit waited on stock + full driver catalog + sequential Odoo partner/product lookups + HOD approve + PFI. Payment submit held `FOR UPDATE` while fanning out lifecycle emails to every internal user. Confirm & Receipt still felt like the old all-in-one fulfill because booking/PDF work sat on the same request; depot PDFs rebuilt a `mail.template` every time.
- **Fixes (behavior preserved):** Parallel stock + filtered drivers on submit; parallel partner/product/warehouse resolves; reusable report mail.templates + non-blocking attachment cleanup; fewer `sale.order` re-reads while advancing booking; lifecycle outbox emit after DB commit (not under lock); Confirm & Receipt returns after payment post and schedules `resumeBookingIfNeeded` via `after()` (explicit Book order still awaits); UI pending label → “Receipting…”.
- **Files:** `live-client.ts`, `service.ts`, `internal-order-actions.ts`, `payment-review-editor.tsx`, payment/order staff pages, this changelog.

### 2026-12-10 — Ops: clear S01525 picking exception activities
- Marked Done the two “Exception(s) occurred on LakeO/OUT/00427” activities on SO `S01525` (historical under-delivery from early Vol@20→qty_done write).
- Current KPC path already matches Evan (done/`vol_at_20`=ordered; `shipped_at_20`=depot Vol@20) — confirmed via OUT/00432.

### 2026-12-10 — Ops: delete last ABC order DO-044 / S01527
- Portal: deleted `DO-2026-000044` (no ABC orders remain).
- Odoo: cancelled `INV/2026/2975` + `INV/2026/2979` locally (no eTIMS credit note); cancelled + unlinked SO `S01527`.
- Stock already restored earlier via `LakeO/IN/00076` — no second IN. Historical `LakeO/OUT/00432` left as done delivery record.

### 2026-12-10 — Fix Stock Inventory hydration (stamp + Force refresh)
- `formatStamp` split Nairobi date/time with fixed `", "` (Node used `at`, browser `,`).
- Force refresh `href` no longer embeds `Date.now()` at render (click still busts cache via `navigate`).
- File: `stock-inventory-client.tsx`.

### 2026-12-10 — Stock Summary colors: vibrant available/reserved
- Table header → Trinity blue; available pills solid green; reserved pills solid `#FFCC00`; stronger product icons and breakdown bar/legend.
- File: `stock-inventory.css`.

### 2026-12-10 — Staff order detail: Documents + Activity share height
- Right column locked to main column height; Documents no longer grows and pushes Activity off-screen.
- Both cards use `minmax(0,1fr)` and internal `overflow-y: auto` lists.
- Files: `staff-orders.css`, `staff-order-bottom-row.tsx`.

### 2026-12-10 — Stock & Inventory: available vs reserved + dealer gate
- Extended Odoo `stock.quant` read (`quantity`, `reserved_quantity`, `available_quantity`) in `getFuelOnHandAtWarehouse`; snapshot now carries per-product total/available/reserved.
- Redesigned Stock Summary (4-col table + pills) and Inventory Breakdown (available vs reserved bar) only; tanks still show physical total.
- Dealer submit + booking recheck use unreserved available stock (`assertFuelAvailableForDealerOrder`); booking credits the SO’s own open reservation.
- Files: `live-client.ts`, `warehouse-stock.ts` (+ test), `stock-inventory-client.tsx`, `stock-inventory.css`, `orders/service.ts`.
- Verified live Lake Oil NBI quants; unit tests for share math.

### 2026-12-10 — Beekey Magumu DO-041 booking error + ABC DO-044 stock restore
- Beekey `DO-2026-000041` / `S01524`: already `DEPOT_DOCS_RECEIVED` with OUT done, `INV/2026/2976`, eTIMS `101195`, sale/loading/gate-pass docs. `fulfillmentError` is **null**. Screenshot “No items available to invoice” was a staff-only Book retry race (invoice path with nothing left to invoice) — not the live order state.
- Dealers never see that message: `bookingError` / `fulfillmentError` only render in staff `StaffOrderActions` on `/intelligence/retail/orders/[id]` (no dealer portal usage).
- Restored completed ABC `DO-2026-000044` litres into bookable Lake Oil stock via `LakeO/IN/00076` (+1,000 L AGO, +1,000 L PMS → `LakeO/Stock`, no eTIMS / no credit note). Portal/Odoo sale for DO-044 left as-is (`DELIVERED`).

### 2026-12-10 — Audit: ABC historical LakeO stock already fully restored
- Reconciled every done ABC (`partner` 6370) LakeO OUT vs restore INs. All portal ABC deliveries came from `LakeO/Stock` only.
- Historical excl ongoing `DO-2026-000044` / `S01527` / `OUT/00432`: ordered **29,500 L AGO + 29,000 L PMS**; shipped 29,498 / 28,999.
- Already restored by `LakeO/IN/00074` (27,500/27,000 for DO-024…033) + `LakeO/IN/00075` (2,000/2,000 for DO-042+043) = **29,500 / 29,000**. Gap **0** — no further IN created (would double stock).
- Ongoing DO-044 (1,000+1,000) correctly left out of restore. Booking balance on that SO is healthy (~207k AGO / ~94k PMS `location_qty_balance`).

### 2026-12-10 — KPC submit: live stage button + faster Odoo path
- Root cause of “Submitting…” forever: UI only full-refreshed every 2s and stayed on QUEUED until late; eTIMS poll slept up to 20s (8×2.5s).
- Depot confirm button polls `/api/orders/[id]/delivery-process` every 750ms and shows accurate stages (update → approve → validate → eTIMS → docs).
- Stamp `UPDATE_ODOO` as soon as the worker starts; parallel Vol @20 move writes; eTIMS poll 1s×12 with early exit; fix DONE `stageJson` merge; dual-kick process runner.
- Files: `kpc-delivery.ts`, `live-client.ts`, `kpc-delivery-panel.tsx`, `api/orders/[id]/delivery-process/route.ts`.

### 2026-12-10 — Ops: Oilden DO-039 AGO 16k → 32k + PFI refresh
- Portal `DO-2026-000039` / Odoo `S01522`: AGO litres 16,000 → 32,000; PFI + `amountDue` recalculated to KES 6,885,439.98 (same unit price 199.231481 + 8% VAT).
- Odoo draft SO line qty/name updated; View PFI regenerates from live portal totals.

### 2026-12-10 — Fix KPC timeline hydration (date “at” vs “,”)
- Depot activity timestamps used `toLocaleString` date+time together; Node rendered `10 Dec 2026 at 12:10`, browser `10 Dec 2026, 12:10` → hydration error overlay.
- Format Nairobi date and time separately with a fixed `", "` join in `kpc-delivery-panel.tsx`.

### 2026-12-10 — Booking race: don’t store stale/aborted txn as fulfillmentError
- DO-044 booked successfully (`DEPOT_DOCS_RECEIVED` + `LakeO/OUT/00432`) but a concurrent Book order left `fulfillmentError` = Neon “transaction is aborted” / stale transition.
- Cleared that error on the order; `resumeBookingIfNeeded` now ignores race/pool noise when booking already finished; `advanceBookingStatus` continues past `StaleOrderTransition`.
- Files: `internal-order-actions.ts`, `service.ts` (+ ops clear on DO-044).

### 2026-12-10 — Ops: restore ABC Lake Oil stock + delete DO-042/043
- Booking blocked on DO-044: AGO `location_qty_balance` was 669 L.
- Restored stock via `LakeO/IN/00075` (+2000 L AGO, +2000 L PMS) — no eTIMS / no credit notes (same pattern as `LakeO/IN/00074`).
- Cancelled Odoo invoices `INV/2026/2965` + `INV/2026/2974` locally (`button_draft` → `button_cancel`; no OSCU/KRA call). SOs `S01525`/`S01526` stay `sale` (cancel blocked while deliveries done).
- Deleted portal orders `DO-2026-000042` + `DO-2026-000043`. Left `DO-2026-000044` (`PAYMENT_CONFIRMED`) for rebook. AGO balance on that SO → 2669 L.

### 2026-12-10 — Instant KPC success modal close
- Close/View Order only needed to stamp `successAckedAt`; was blocking the UI on server action + `revalidatePath`. Now dismisses locally first, acks in background.
- Files: `kpc-delivery-panel.tsx`.

### 2026-12-10 — Fix stuck review modal after successful KPC retry
- DO-043 had already completed (LOADING + eTIMS) while review modal stayed open on stale FAILED UI; retry then hit “not awaiting KPC”.
- Close review whenever process is COMPLETED / success; ignore “not awaiting” by refreshing; clear FAILED crumbs from `stageJson` on run start; don’t auto-resume FAILED after eTIMS exists.
- Files: `kpc-delivery-panel.tsx`, `kpc-delivery.ts`, `orders/[id]/page.tsx`.

### 2026-12-10 — Fix pickingId crash + submit button progress
- Root cause of FAILED `pickingId is not defined`: `invoiceAndEtims` still returned bare `pickingId` after the arg was removed; now returns `null` and `processKpcDelivery` sets the real picking id.
- Stage progress callbacks during Odoo KPC steps (`UPDATE_ODOO` → `PUBLISH`) so activity + UI update live.
- Review modal Confirm button cycles step labels (submitting → approving → validating → invoice/eTIMS → success green); polls refresh while busy.
- Files: `live-client.ts`, `types.ts`, `kpc-delivery.ts`, `kpc-delivery-panel.tsx`, `depot-order-detail.css`.

### 2026-12-10 — KPC Bill of Lading remove / replace
- Depot KPC panel: after upload, **Remove** clears the file card and restores the dropzone so a different BOL can be chosen.
- Persisted draft BOL cleared via existing `clearBol` draft action; clear allowed even if Vol @20 is incomplete.
- Uploaded state restyled: success-tint card, icon well, Ready + size, full-width View/Remove action pills (no stacked X).
- Bill of Lading title moved inside the card (table-header style) so the card aligns with the Vol @20 table; filename is secondary weight.
- Files: `kpc-delivery-panel.tsx`, `depot-order-detail.css`, `kpc-delivery.ts`.

### 2026-12-10 — KPC Vol @20 = Evan pattern (shipped vs ordered)
- Audited Evan Otiato depot OUTs: when Vol @20 ≠ ordered, `shipped_at_20` holds the corrected litres and `vol_at_20` / `qty_done` / invoice stay **ordered** (e.g. `LakeO/OUT/00417` 10000→9907).
- Policy locked: depot Vol @20 → `shipped_at_20`; hidden `vol_at_20` = ordered; invoice + eTIMS always ordered (ops may report Vol @20).
- Removed `alignInvoiceQuantitiesToPicking` (was rewriting invoice lines down to shipped).
- Files: `live-client.ts`, `docs/odoo-kpc-delivery-field-mapping.md`.

### 2026-12-09 — KPC delivery: Shipped Out V20 + eTIMS qty align
- Root cause of “Processing…” then failure: Odoo constraint **Shipped Out V20 cannot be zero** — we wrote `vol_at_20` only; now also write `shipped_at_20` (+ `is_volume_20`).
- After validate, eTIMS rejected ordered vs delivered litres; `alignInvoiceQuantitiesToPicking` drafts/resyncs invoice lines to shipped Vol @20 before OSCU send.
- Submit retries FAILED rows with the same idempotency key; stage stamps only after Odoo success; LOADING transition tolerates concurrent advance; doc inserts are idempotent.
- Ops: `DO-2026-000042` / `S01525` completed → `LOADING`, eTIMS `101161`, gate pass + eTIMS docs stored.
- Files: `live-client.ts`, `kpc-delivery.ts`, `docs/odoo-kpc-delivery-field-mapping.md`.
- **Superseded 2026-12-10:** invoice/eTIMS stay on ordered; see entry above.

### 2026-12-09 — KPC delivery panel visual polish
- Softened bland KPC Details / Activity / action bar: accent rail, head wash, inset table, fuel chips, richer upload dropzone, timeline connector, button hover depth. Uses `--tri-*` type/space. Fixed double “L” from `formatLitres` + extra `L`.
- Button labels (Save as Draft / Submit Delivery Details): `font-weight` after `font: inherit` so weight sticks; bumped to `--tri-weight-black`.
- Review & Confirm modal rebuilt to mockup: icon meta row, quantities card + total, BOL/PDF + View, transport card, horizontal next-steps flow with badges, info alert, footer actions (`dp-review__*`).
- Meta icon wells refined; eTIMS badge locked to same 2.2rem icon box + fixed flow-card height so step 5 matches peers.
- Meta row: fixed icon centering (label `span` rule was overriding grid), premium wells + dividers + dedicated label/value classes.
- Files: `src/app/depot/depot-order-detail.css`, `src/components/depot/kpc-delivery-panel.tsx`.

### 2026-12-09 — Depot login/dashboard Prisma pool saturation
- Root cause: `ensureOperationalDepots()` ran on every depot layout/page load (upserts + legacy remaps + tickets), exhausting Prisma `connection_limit=5` on Neon. Auth then looked like “Invalid credentials”; post-login dashboard crashed with “This page could not load”.
- Fix: process-level TTL cache for ensure; bump local pool to 12; drop duplicate ensure from depot layout; portal login reads FormData for autofill.
- Files: `src/lib/depots/catalog.ts`, `src/lib/prisma.ts`, `src/app/depot/(portal)/layout.tsx`, `src/components/access/portal-login.tsx`.

### 2026-12-09 — Depot login Safari autofill vs real password
- DEPOT account for `amwaura@trinityenergyltd.com` is ACTIVE and provisioned; server rejects were `userFound: true` + bcrypt mismatch (`passwordLen` 12 or 15). API login with `THEFLASH@254` returns 200.
- Re-hashed password on DEPOT+DEALER rows; cleared AuthAttempt lockouts; portal login prefers live `input.value`, `autoComplete=off`, dev char-code logs on reject.
- Files: `src/components/access/portal-login.tsx`, `src/lib/auth.ts`.

### 2026-12-09 — Gate pass only after depot validates delivery

- Booking docs = sale order + loading order only; advance to `DEPOT_DOCS_RECEIVED` without gate pass.
- `processKpcDelivery` prints gate pass after picking is `done`, then invoice/eTIMS.
- Files: `live-client.ts`, `service.ts`, `types.ts`, dealer order copy, `booking.db.test.ts`.

### 2026-12-09 — Dealer min order 1000 L + PFI micro-price display

- `src/lib/orders/order-input.ts` / `order-input.test.ts` / `place-order-form.tsx`: PMS and AGO each require ≥ 1000 L (0/blank still means not ordered).
- `src/lib/orders/pfi-pdf.ts`: unit price column keeps sub-cent frozen prices (e.g. `0.000925`) instead of forcing `toFixed(2)`.
- Ops (prod DB, not code): ABC demo order `DO-2026-000042` / PFI `S01525` repriced to current ABC station rates (KES 2.01), Odoo SO lines updated, payment submission deleted → `AWAITING_PAYMENT`.
- Ops (2026-12-09 evening): Restored ABC demo litres to Lake Oil via receipt `LakeO/IN/00074` (+27,500 L AGO, +27,000 L PMS) without eTIMS/credit notes (Odoo return wizard forces To Refund). Deleted portal ABC orders DO-024…033; kept `DO-2026-000042`. Booking Depot Stock AGO rose 167 → ~27,667.

### 2026-12-09 — KPC delivery processing (split booking from eTIMS)

- Booking now stops after SO confirm + gate/loading/sale docs (`bookFuelOrder`); no premature validate/invoice/eTIMS.
- Depot submits Vol @20 + Bill of Lading → durable `OrderDeliveryProcess` → Odoo `is_depot` / `vol_at_20` / `mandatory_document` → HOD approve → validate → invoice → eTIMS → Loading.
- Verified field map: `docs/odoo-kpc-delivery-field-mapping.md`.
- Migration `20261209180000_kpc_delivery_processing` applied to staging + production Neon.
- Depot UI: KPC panel, review/success modals, release gated until Loading (legacy eTIMS orders still releasable).

### 2026-12-09 — Order lifecycle email outbox (all milestones)

- Replaced best-effort status-only / SPE-only payment notify with durable `OrderLifecycleEvent` + `OrderNotificationDelivery` outbox.
- Central API: `src/lib/orders/lifecycle-notify/` (emit, recipients, branded templates, drain/retry, snapshots).
- Emitters: `recordTransition`, `submitDealerOrder`, `submitPayment`, payment review (incl. partial/full funded), truck release, stock receipt.
- Cron: `vercel.json` → `/api/internal/order-notifications/drain` guarded by `CRON_SECRET` (documented in `.env.example`).
- Migration: `prisma/migrations/20261209150000_order_lifecycle_notifications/` — applied to **staging** and **production** Neon (2026-12-09).
- Host: `CRON_SECRET` added on Vercel Production + Preview; `EMAIL_FROM` / `RESEND_API_KEY` already present (shared); domain verified.
- Tests: `lifecycle-notify.test.ts` + `lifecycle-notify.db.test.ts`; legacy payment notify → no-op; completion report `docs/order-lifecycle-emails-completion-report.md`.

### 2026-12-08 — Fix truncated staff-role-templates (Vercel build)

- `resolveInviteRole` in `src/lib/users/staff-role-templates.ts` was cut off after `templateId` (syntax EOF) — broke Vercel production/preview builds for the order-details commit.
- Restored the remainder (`templateName`, non-template role path).

### 2026-12-08 — Station labels + remove Settings System tab

- Station UI was preferring `tradingName` (often the dealer/Odoo trading alias), so Dealer & Station panels showed the dealership twice (e.g. Rimpa order showed RABAN for Station).
- Added `stationDisplayName` / `stationDisplayNameOrNull` and switched staff/dealer/depot order surfaces, home, insights, messaging, stock exports, and users labels to prefer portal `station.name`.
- Removed Settings → **System** subtab (nav, page data load, Roles catalog `settingsSystem`, admin redirect now → Stations).

### 2026-12-08 — Ops: align RTG order/PFI + finish stuck Migori delivery

- **DO-2026-000035** (Ready To Go / S01518): portal lines were 2 L PMS + 3 L AGO after a dealer typo; Odoo qty already 2,000 / 3,000. Updated portal lines, regenerated PFI totals (`amountDue` / proforma → **KES 1,067,400.00**), and fixed Odoo line names to “PMS — 2,000 L” / “AGO — 3,000 L”.
- **DO-2026-000016** (Migori / S01408): stuck at `DEPOT_DOCS_RECEIVED` with empty transports. Odoo truck line had **Charles Thiongo** / **KCD 648S**. Created portal transport from that, released via depot release path → `IN_TRANSIT`, stock-receipted 5,000 PMS + 5,000 AGO into Migori `PMS-1` / `AGO-1` → order **DELIVERED** (tank closings now 5,000 each).
- Data-only ops on live Neon + Odoo; no app code change.

### 2026-12-08 — Migrate live DB: User.staffRoleTemplateId

- Schema already had nullable `User.staffRoleTemplateId` → `StaffRoleTemplate` (Roles invite WIP); live Neon lacked the column, so `prisma generate` + credentials `findFirst` broke localhost staff login against prod.
- Added `@@index([staffRoleTemplateId])` and migration `prisma/migrations/20261208120000_user_staff_role_template/` (nullable column + FK ON DELETE SET NULL + index).
- Applied via `production:migrate:preflight` then `TRI_ALLOW_PRODUCTION_MIGRATE=1 production:migrate:deploy` against `ep-quiet-wildflower-zaag2pmh`. Verified column present and full `user.findFirst` succeeds for ACTIVE SUPER_ADMIN.

### 2026-12-08 — Roles matrix: modules, tabs, and sections

- Catalog (`app-modules.ts`): Settings → System; Dealer/Depot Support → Raise / My Tickets / FAQ / Contact; nested Stock/Users/Settings already present.
- Roles UI: clearer “Includes all N sections” parent hint + child row inset; expand defaults unchanged.
- Enforcement: Users sub-tabs, Settings System + station/tank `.act` child keys, Stock Sale sections, middleware `canViewNavTab(settings)`, Depot Support sections for INTERNAL staff.
- Tests: `catalog-coverage.test.ts` asserts live nav keys exist in the catalog; inheritance tests for parent/child grants.
- Branch: `feature/user-role-fixes` (no push).

### 2026-12-07 — Event-driven view loader (system-wide)

- **Why:** the loader decided "arrived" from DOM heuristics (`contentSignature`, URL change, a patched `fetch`, any tab click), so it could leave before the destination rendered or hang on same-URL refreshes.
- **Store:** `src/lib/ui/navigation-store.ts` (+ tests) — transition ids, supersede/double-click/redirect/fail/cancel. Ready = route committed + that commit's effects ran + no route fallback (`PageLoader` / `NavigationBoundary`) + no critical data hold. No timers. Dev / `localStorage.tri-nav-debug=1` timing records on `window.__triNav`.
- **Signals:** `route-commit-signal.tsx` (pathname/search commit, Next history entry for same-URL redirects, app-router push/replace incl. Next's redirect boundary); `useNavigationBoundary`, `useNavigationHold`, `useTrackedRouter`, `beginNavigation` in `src/lib/ui/navigation.ts`.
- **Subscribers:** `view-change-loader.tsx` (capture-phase link clicks + popstate only; fetch patch and tab trigger removed) and `sign-in-splash.tsx` (dismiss + stages from real phases; 900ms stage interval removed). Deleted `loader-content.ts` and `viewHasArrived` / `rscTarget`.
- **Errors:** `RouteError` + `error.tsx` for root, staff (`/intelligence`), dealer and depot portals + `global-error.tsx`; each fails the pending transition and offers retry.
- **Holds:** dealer support list, support ticket detail (dealer + depot), retail users, deep-linked messaging thread (`?c=`).
- **Router migration:** 24 `useRouter().push/replace` sites → `useTrackedRouter`.
- **Double submit:** staff Retry sync / Generate PFI, staff support (update/resolve/close/reopen/create), depot Submit Ticket, note-taker Start now, stock receipt (one at a time across cards), admin user row actions, retail users row menu, messaging start chat.
- **Verification:** dev-only `/dev/nav-lab` (404 in prod unless `TRI_NAV_LAB=1`) + `scripts/verify-nav-loader.mjs` (17/17: 0 ms–60 s delays, client hold, failure, redirects, rapid, double click, back/forward, slow network, offline) and `scripts/verify-nav-portals.mjs` (29/29 across Dealer, Staff, Depot).
- Also: quotation PDF route `amountDue` null fallback (type error).

### 2026-12-04 — Stop brand loader sticking after stock receipt refresh

- Receipt stock calls `router.refresh()` (same URL RSC). The fetch watcher started the page loader, and arrival rules required a URL change — so “Preparing your stock reports…” never cleared.
- Skip same-URL RSC in the loader fetch watch; if a same-URL loader did start, dismiss once the skeleton is gone.
- Files: `view-change-loader.tsx`, `loader-routes.ts`, `loader-routes.test.ts`.

### 2026-12-04 — Dealer sales quotation + payment confirmation downloads after book

- Once status is **Order booked** or later, dealer Documents list links Sales quotation and Payment confirmation to downloadable PDFs.
- APIs: `/api/orders/[id]/quotation`, `/api/orders/[id]/payment-confirmation` (dealer of the org + staff with orders.view).
- Files: `booked-docs.ts`, `booked-docs-pdf.ts`, `booked-docs.test.ts`, quotation + payment-confirmation routes, dealer `orders/[id]/page.tsx`.

### 2026-12-04 — Email dealer + all internal staff on every order status change

- On each successful status transition, email every **ACTIVE INTERNAL** user and every **ACTIVE DEALER** user on the order’s organisation (deduped).
- Hooked from `recordTransition` (all normal order path stages) and Stock Receipt’s DISPATCHED→IN_TRANSIT→DELIVERED moves.
- Best-effort via `after()` / fire-and-forget; never fails the order write. Staff link → retail order; dealer link → dealer order.
- Files: `order-status-notify.ts`, `order-status-notify.test.ts`, `service.ts`, `stock-receipt.ts`, `package.json`.

### 2026-12-04 — Fix prod build: no maxDuration in "use server" actions

- Vercel build failed: `export const maxDuration` is illegal in `actions.ts` ("Only async functions are allowed").
- Keep `maxDuration = 300` on payment + order detail pages only (covers the Confirm & Receipt server action).

### 2026-12-04 — Confirm & Receipt awaits full book → docs (300s)

- Root cause of early “Book order”: confirm returned after payment while booking ran in `after()`, and/or the route `maxDuration` was **60s** so Odoo fulfill was cut off.
- Confirm now **awaits** `resumeBookingIfNeeded` (force) before redirect; button shows **Receipting & booking…** until done.
- Raised `maxDuration` to **300** on payment page and order detail (not in `"use server"` actions file).
- Redirect adds `booked=1` when status is `DEPOT_DOCS_RECEIVED`; banner confirms docs ready.
- Files: `internal-order-actions.ts`, `actions.ts`, `payment/page.tsx`, `orders/[id]/page.tsx`, `payment-review-editor.tsx`.

### 2026-12-04 — Auto-book after Confirm still finishes (no manual-only path)

- Confirm still schedules booking in the background; Book order is resume, not the primary path.
- Fast-path when Odoo docs/eTIMS already on the order: advance to `DEPOT_DOCS_RECEIVED` without re-calling fulfill.
- Manual Book order forces the booking claim; opening a mid-path order auto-resumes booking.
- Show Book order through `KRA_INVOICE_RECEIVED` until depot handoff status is set.
- Production: repaired ABC `DO-2026-000029` to `DEPOT_DOCS_RECEIVED`.
- Files: `service.ts`, `internal-order-actions.ts`, `orders/[id]/page.tsx`.

### 2026-12-04 — Loaders stay until the destination view is actually ready

- Removed the hard **4s** dismiss cap on `ViewChangeLoader` and `SignInSplash` that uncovered the old page before slow navigations finished.
- Overlay/splash now last exactly until arrival rules pass (`viewHasArrived` / `destinationContentReady` + one paint) — no early timeout.
- Files: `view-change-loader.tsx`, `sign-in-splash.tsx`.

### 2026-12-04 — Confirm & Receipt: stop Application error on long booking

- Root cause: Confirm awaited `continuePaidOrder` (Odoo book → KRA → docs) in the same request; Vercel killed it after payment already posted → Application error; refresh showed payment “already reviewed” with only Cancel; order stuck at `WAITING_KRA_INVOICE` with `bookingStartedAt` set.
- Fix: return after payment confirm; schedule booking via `after()` in `internal-order-actions.ts`. Reviewed payment CTA label → “Back to order”.
- Production repair: ABC `DO-2026-000028` advanced to `DEPOT_DOCS_RECEIVED` (docs/eTIMS/depot were already present).
- Files: `service.ts`, `internal-order-actions.ts`, `payment-review-editor.tsx`.

### 2026-12-03 — ABC Customer Service full order-process Word + PDF

- Reused ABC dealer HD screenshots; added staff login/home/payment review + depot login/order docs/release captures (`abc-cs-screenshots/`).
- 23-step CS deck: dealer → staff Confirm & Receipt → depot docs/release → on the way → stock receipt.
- Deliverables: `Trinity-ABC-Customer-Service-Order-Process.docx` + `.pdf`.
- Scripts: `capture-abc-cs-staff-depot.mjs`, `build-abc-cs-order-flow-docx.py`, `build-abc-cs-order-flow-pdf.mjs`.

### 2026-12-03 — ABC dealer-only order-process Word + PDF (production HD)

- Dealer-facing presentation only (no staff/depot UI pages): invite set-password → Access → login → place/pay → booked docs → on the way → Stock Receipt.
- Production captures on `dealer-portal-murex.vercel.app` at 1440×900 @2x (13.3" MBP Retina); ABC Supplies Limited / ABC Station; Equity-only PFI.
- Live Confirm & Receipt for new DO-026 blocked by Odoo prepayment ledger permission on the API user; post-booking document/transit/receipt slides use completed ABC `DO-2026-000024` (real eTIMS/sale/loading/gate).
- Deliverables: `Trinity-ABC-Dealer-Order-Process.docx` + `.pdf`, screenshots in `abc-dealer-screenshots/`.
- Scripts: `capture-abc-dealer-order-flow.mjs`, `capture-abc-dealer-order-flow-continue.mjs`, `build-abc-dealer-order-flow-docx.py`, `build-abc-dealer-order-flow-pdf.mjs`.

### 2026-12-03 — Lock Stock Receipt after first completion

- Once receipted, order card is read-only (inputs + Receipt stock greyed); server rejects a second save.
- Editable again only when a new DISPATCHED/IN_TRANSIT delivery appears.
- Files: `stock-receipt.ts`, `stock-receipt-panel.tsx`, `dealer-stock-reporting.css`.

### 2026-12-03 — Stock Receipt single yellow Receipt stock action

- One CTA only: **Receipt stock** (no separate Update receipt). Same save still writes tank split, applies opening stock, and completes the order.
- Button uses `ssr__btn ssr__btn--primary` (was white: wizard classes outside `.ssw`).
- File: `stock-receipt-panel.tsx`.

### 2026-12-03 — Stock Receipt lists in-transit orders after depot release

- Root cause: list/save required `deliveredAt`, but truck release only sets `IN_TRANSIT` + `dispatchedAt`, so dealers only saw the empty tank-capacity card.
- Unreceipted `DISPATCHED` / `IN_TRANSIT` orders now appear; first receipt no longer needs a pre-set `deliveredAt`; receipt still completes → `DELIVERED`.
- UI copy + shortfall note: tank totals vs ordered; under-receipt stays out of opening and feeds wet/stock-sale variance.
- Files: `stock-receipt.ts`, `stock-receipt-panel.tsx`, `dealer-stock-reporting.css`.

### 2026-12-03 — Premium Confirm Truck Release modal

- Fixed copy overflowing/clipping: portal dialog to `document.body`, drop panel `overflow: hidden`, force `white-space: normal` + wrap on copy.
- Sleeker layout: blurred backdrop, gold wash header, truck icon, fact strip, close control; tokens for type/space.
- Files: `release-truck-button.tsx`, `depot-home.css`.

### 2026-12-03 — Add depot under existing manager (invite UX)

- Typing an email that already holds DEPOT access shows: already manager at depot X — pick another depot to add; name fields hidden (reuse existing).
- `GET /api/retail/invite/depot?email=` lookup; POST allows omitting first/last when extending; button “Add depot under manager”.
- Files: `depot-invite.ts` (`lookupDepotManagerByEmail`), invite route GET+schema, `retail-users-client.tsx`.

### 2026-12-03 — Tracker Loading + live order updates + multi-depot managers

- **Tracker:** `DEPOT_DOCS_RECEIVED` now completes the booked step and activates **Loading** on dealer/staff trackers (`state-machine.ts` + tests). Matches depot detail tracker.
- **Live updates:** Pusher `private-order-*` / dealer-org / depot / staff-orders channels; `notifyOrderChanged` after booking + order actions; `OrderLiveRefresh` soft-`router.refresh()` on dealer/staff/depot shells and order detail pages. Auth extended in messaging Pusher route.
- **Multi-depot managers:** `DepotMembership` (+ migration/backfill); invite accepts multiple depots; one live manager per depot (app check); same email can gain more depots; depot header switcher + `/api/depot/active`; Users list shows all managed depots.
- Files: `state-machine.ts`, `live.ts`, `live-access.ts`, `order-live-refresh.tsx`, `pusher/*`, `actions.ts`, `service.ts`, `depot-invite.ts`, `memberships.ts`, retail invite UI, depot shell/layout, prisma schema/migration.

### 2026-12-03 — Confirm & Receipt runs full book → KRA → dealer/depot docs

- After booking, KRA blocked with `waiting_picking` until the OUT delivery was validated; posting alone never sent eTIMS; PDF pull used `/web/session/authenticate` which rejects API keys.
- Fix in `fulfillPaidOrder`: validate fuel pickings (qty_done + Trinity volumes + `button_validate`), post **all** SO invoices, send via `account.move.send` with `l10n_ke_checkbox_oscu`, render PDFs through temp `mail.template` + `ir.attachment` (no web session). Longer RPC timeout for the run.
- Verified ABC `DO-2026-000024` / `S01483` → `DEPOT_DOCS_RECEIVED` with eTIMS + sale/loading/gate on `LAKE_OIL_NRB`.
- Files: `live-client.ts`, `types.ts`.

### 2026-12-03 — Auto-book after Confirm & Receipt (prepayment + allocation wizard)

- Root cause: Odoo holds cash customers until a **customer prepayment** funds the SO; portal posted plain inbound payments. `action_book_order` then opens `delivery.wizard` (Allocation Matrix), which the portal never confirmed.
- Fix: `createPaymentDraft` / `writePaymentDraft` set `is_prepayment` + `sale_order_id`; `advanceFuelOrder` auto-completes `delivery.wizard` with full remaining litres then continues HOD marketing → approved.
- Files: `live-client.ts`, `types.ts`, `service.ts` (pass quotation id), `receipt-preview.ts`, `live-client.payments.test.ts`.

### 2026-12-03 — Finish Rutiben portal order wipe

- Deleted remaining Rutiben portal order `DO-2026-000023` (payments/docs/PFI cascade). Odoo `S01477` + payment `16025` were already cancelled.
- Script: `scripts/wipe-rutiben-portal-orders.ts` (dry-run / `--apply`). Remaining Rutiben portal orders: **0**. Dealer org/users/stations kept.

### 2026-12-03 — Soften next-auth CLIENT_FETCH_ERROR overlay

- Transient `/api/auth/session` failures ("Load failed" / aborted / offline / HMR) no longer open the Next.js red overlay (console.error → warn filter; avoid `next-auth/utils/logger` which is not a public export).
- ViewChangeLoader fetch patch: never throw; defer `bridge.start` with `queueMicrotask` so session/RSC fetches are not interrupted by `flushSync`.
- Files: `auth-provider.tsx`, `view-change-loader.tsx`.

### 2026-12-03 — Dealer Payments card spacing polish

- Restyle the post-submit Payments sidebar card: equal summary tiles, no mid-amount wrap, payment rows as bordered blocks aligned like Documents.
- Files: `src/app/dealer/(portal)/orders/[id]/page.tsx`, `src/components/dealer/order-tracking.css`.

### 2026-12-03 — Fuel Pricing polish + accurate full-screen loaders

- **Fuel Pricing:** restore Edit Station card width (`.tm-modal__card.sp-edit-card` → 44rem), allow fuel labels to wrap, harden grid/inputs (`min-width: 0`) so Transport Margin stays inside PMS/AGO borders.
- **Cover modes:** portal orbit + welcome splash are full-viewport (`z-index: 100`, `.bl-overlay--full` / splash); page skeleton stays under chrome (`z-index: 40`). Lock CSS elevates headers only for under-header cover.
- **Timing:** dismiss splash/ViewChange only when destination portal shell is ready (`destinationContentReady` / `viewHasArrived`); no early frame heuristics; safety max **4s**. Never treat login `.dl` as arrived for intelligence destinations.
- Files: `platform-settings.css`, `brand-loaders.css`, `sign-in-splash.css`, `view-change-loader.tsx`, `sign-in-splash.tsx`, `loader-content.ts`, `loader-routes.test.ts`, `loader-content.test.ts`.
- **Manual check:** Edit Station fuel grid; staff/depot/dealer login splash covers header until shell ready; Modules→Retail full orbit; Orders→Analytics under-header skeleton; throttled nav never flashes previous page uncovered.

### 2026-12-03 — Depot order detail: Station/Destination use station name

- Dealer & Destination card no longer prefers `tradingName` (often the dealer legal name) for Station and Destination; uses `station.name` first (e.g. Kabati Kitui).
- Same preference on depot orders list + home. Files: `orders/[id]/page.tsx`, `orders/page.tsx`, `dashboard/page.tsx`.

### 2026-12-03 — Depot login hero: two-line headline

- Brand panel now reads “Reliable operations for” / “a stronger tomorrow.” (yellow) instead of orphaning “a” on its own line.
- File: `src/app/depot/login/page.tsx`.

### 2026-12-03 — Depot detail tracker: docs completed → Loading until release

- When status is `DEPOT_DOCS_RECEIVED` (and other loading statuses), "Documents at depot" is **Completed** and **Loading** is active.
- **On the Way** becomes active only after Release Truck (`IN_TRANSIT` / dispatched).
- File: `src/lib/depots/orders-tracker.ts` (`depotDetailTrackerSteps`).

### 2026-12-03 — Defer Odoo payment draft until staff Confirm & Receipt

- Dealer Pay PFI submit no longer calls `pushPaymentToOdoo`; portal stores the payment only.
- Staff confirm creates the `account.payment` draft (if missing) then posts it; flag cancels a draft only when one exists.
- Tests updated for Equity-only + deferred draft. Files: `src/lib/orders/service.ts`, `payments.db.test.ts`, `order-input.db.test.ts`.

### 2026-12-03 — Fix production build (depot CSS + tracker export)

- Vercel production/preview failed after #114/#113: `depot-home.css` unclosed `.dp-home__donut-n` block; `depotDetailTrackerSteps` imported but missing.
- Closed the donut CSS rule; implemented `depotDetailTrackerSteps` on `orders-tracker.ts` (Documents → Loading → On the Way → Delivered).
- Files: `src/app/depot/depot-home.css`, `src/lib/depots/orders-tracker.ts`.

### 2026-12-03 — Pay PFI modal Equity-only (KCB removed)

- `PFI_BANK_ACCOUNTS` now lists Equity only, so Pay PFI no longer offers KCB.
- KCB kept in `PFI_LEGACY_BANK_ACCOUNTS` for staff lookup of older submissions; new dealer submits use `payableBankAccountByNumber` (Equity only).
- New PFI PDFs keep the two-column bank block matching Odoo: left = full Equity; right = Beneficiary only (other KCB fields blank) via `PFI_PDF_BANK_COLUMNS`.
- Files: `src/lib/company/pfi-settings.ts`, `src/lib/orders/pfi-pdf.ts`, `src/lib/orders/payments.ts`, `src/lib/orders/service.ts`, `src/lib/orders/receipt-preview.ts` (+ tests), `src/lib/orders/payments.db.test.ts`.

### 2026-12-03 — ABC Supplies Limited dummy customer in Odoo + portal link

- Created production Odoo customer **ABC SUPPLIES LIMITED** (`res.partner` **6370**) for presentation/dummy order-process work (not a live trading dealer).
- Created Odoo station analytic **ABC Station** (`account.analytic.account` **173**, plan Stations) linked to that partner.
- External IDs: `__export__.res_partner_6370_abc_supplies`, `__export__.account_analytic_account_173_abc_station`.
- Partner defaults: Kenya, Immediate Payment, Fuels/Commercials/Contact Onboarded tags, receivable/payable + default KES pricelist, `ref=ABC`.
- Portal: org `ABC` renamed to **ABC Supplies Limited** and linked to partner 6370; **Demo Station** → **ABC Station** (`abc-station`) with partner + station External IDs; PMS/AGO tanks ensured; dealer user `dealer@abcdealers.example` rebound.
- Code: `STATION_FULFILLMENT` entry for `abc-station` → Lake Oil Nairobi; `official-dealers.json` ABC row; seed org name updated.
- Files: `src/lib/integrations/odoo/quotation-contract.ts`, `src/lib/dealers/official-dealers.json`, `prisma/seed.ts`, portal DB (local).

### 2026-12-02 — Rutiben order-process Word/PDF (live order + Odoo docs)

- Deleted prior ABC `DO-DEMO-*` and previous Rutiben presentation order `DO-2026-000021`; cancelled Odoo `S01442` + payment `15918`; cancelled duplicate `S01476` / deleted `DO-2026-000022`; cancelled payment draft `16025` and presentation quotation `S01477` after capture.
- Placed live Rutiben order `DO-2026-000023` (Kabati Kitui, 10k PMS + 10k AGO) with real PFI/`S01477` for early steps; payment confirmation + staff review captured without posting live receipt.
- Post-booking docs: real Rutiben eTIMS/KRA sample from Odoo (`INV/2026/2829` / S01266) plus loading/gate/sale attachments shown on dealer + depot pages.
- Deliverables: `docs/presentations/order-process-flow/Trinity-Rutiben-Order-Process.docx` + `.pdf` + `rutiben-screenshots/` (19 steps). Scripts: `capture-rutiben-order-flow*.mjs`, `build-rutiben-order-flow-docx.py`, `build-rutiben-order-flow-pdf.mjs`.

### 2026-12-02 — Order process Word/PDF presentation (localhost HD)

Built a 15-step editable Word walkthrough (+ matching PDF) of the dealer → staff → depot → stock-receipt order lifecycle, with full-screen 1920×1080@2x localhost screenshots (Next.js badge removed).

- Scripts: `scripts/capture-order-flow-presentation.mjs`, `scripts/build-order-flow-docx.py`, `scripts/build-order-flow-pdf.mjs`
- Output: `docs/presentations/order-process-flow/Trinity-Order-Process.docx`, `.pdf`, and `screenshots/*.png`
- Local-only demo prep for accurate Stock Receipt shot: Demo Station tanks seeded; `DO-DEMO-008` `deliveredAt` set so the receipt workspace lists the in-transit order

### 2026-12-02 — Depot Support Centre mockup reconstruction
- Root cause: page used `ss-hero` (not in shared cinematic hero selectors) so photo/hero type never applied; stats row was Raise button + wrong order. Rebuilt on `so-hero`, 5 KPI cards, 3-col cards, category/date filters, table empty state, split right cards + timeline connectors.
- Files: `support/page.tsx`, `depot-support.css`.

### 2026-12-02 — Depot Order Details corrective reconstruction
- Root cause: `.so-progress` brand colors (`--so-blue`/`--so-gold`) scoped under `.so` only → transparent done/active dots on `.dp-order`. Fixed with local vars + explicit hex fills; densified cards; header Release Truck(s) for multi-truck.
- Files: `depot-order-detail.css`, `orders/[id]/page.tsx`.

### 2026-12-02 — Depot Orders corrective reconstruction
- Hardened `.dp-orders` grids with `!important`; collapse only ≤900px; fixed card heights + internal table scroll; 5-col filters (Apply/Clear separate); colgroup table; client CSS import. Values from `amountDue` (dashes when null).
- Files: `depot-orders.css`, `depot-orders-workspace.tsx`.

### 2026-12-02 — Depot home residual density pass
- After mid-stop resubmit: verified 2-col workspace already live; tightened KPI (6.7rem/113px), QA, EPRA/status mins, donut 9rem, open-btn, page bottom padding. At 1645×928: bottoms align (0px), scrollH≈935.
- Files: `depot-home.css`.

### 2026-12-02 — Depot home fidelity polish pass
- Tightened KPI/QA/EPRA/status proportions toward mockup (~1645×928); kept 2-col workspace + 4 KPI/QA cols; short-laptop density media; EPRA/status min-heights for bottom alignment when EPRA empty.
- Files: `depot-home.css`.

### 2026-12-02 — Depot Orders Management mockup reconstruction
- Rebuilt `/depot/orders` to match approved mockup: cinematic hero, 5 floating KPIs, status tabs, period/dealer/search filters, premium 7-col table with selection, Order Tracking panel + 5-stage progress. amountDue for Value when present.
- Files: `orders/page.tsx`, `depot-orders-workspace.tsx`, `orders-tracker.ts`, `depot-orders.css`.

### 2026-12-02 — Loader: no squeezed hero above skeleton
- Scroll-lock was breaking sticky nav so the previous page hero peeked above the overlay. Fix: scroll to top on show, pin chrome `position: fixed`, clamp overlay offset to nav height, hide `.sp-main`/`.dp-content` while locked.
- Files: `view-change-loader.tsx`, `brand-loaders.css`.

### 2026-12-02 — Depot home dashboard mockup reconstruction
- Rebuilt Depot & Operations home to match approved mockup: compact hero, floating horizontal KPIs (gutter-aligned), attention table, independent Quick Actions row, EPRA + horizontal donut/legend. Logic/data unchanged.
- Files: `depot/(portal)/dashboard/page.tsx`, `depot-home.css`.

### 2026-12-02 — Loader overlay keeps header fixed + flush
- View-change skeleton no longer squeezes/hides the portal header or leaves a gap under it: live chrome offset sync, scrollbar-gutter, lock only main content (not header), CSS `--bl-chrome-offset`.
- Files: `view-change-loader.tsx`, `loader-lock.ts`, `brand-loaders.css`.

### 2026-12-02 — Clip summary Total Stock bleed
- Stock Summary yellow Total bar was overflowing into the gap under Inventory Breakdown; clip side cards (`overflow: hidden`).
- Files: `stock-inventory.css`.

### 2026-12-02 — Side cards match mockup (no fake capacity)
- Restyled Stock Summary (qty + share %, yellow Total Stock bar) and Inventory Breakdown (on-hand + composition bar/legend). No invented tank capacity / “of X L”.
- Files: `stock-inventory-client.tsx`, `stock-inventory.css`.

### 2026-12-02 — Stock card header no longer covered by bay
- Tank stage was overflowing the flex card and painting over the heading/unit toggle. Constrain `.si-scene`/`__stage` to remaining space; keep `.si-card__head` above with solid card background.
- Files: `stock-inventory.css`.

### 2026-12-02 — Widen AGO glass fill
- AGO pane/cutout widened `343→365` so diesel liquid reaches the right glass edge like PMS (`?v=56`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell-cutout.

### 2026-12-02 — Realistic flowing liquid (same panes)
- Replaced flat sticker fills with depth gradients, dual seamless surface waves, meniscus/specular highlights, and glass sheen. Same tank/pane geometry; reduced-motion supported.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`.

### 2026-12-02 — Liquid flush to glass (v55)
- Recut shell holes to measured glass interior (`pms 172,96,353×212` / `ago 777,96,343×212`), radius 14; liquid fills 100% width; no inner box; ladders opaque. `?v=55`.
- Files: `industrial-stock-tank.tsx`, shell-cutout + chamber-back.

### 2026-12-02 — Liquid edge-to-edge inside glass bezel
- Cutouts locked to inner glass bezel (`pms 176,98,348×208` / `ago 736,96,340×210`, `?v=54`); liquid fills hole width 100%; chamber-back is natural shell metal; ladder restore limited to ladder columns only.
- Files: `industrial-stock-tank.tsx`, shell-cutout + chamber-back.

### 2026-12-02 — Liquid fills full glass (no inner container)
- Expanded shell cutouts to the full outer glass faces; chamber-back uses natural tank metal (not a dark box). Liquid is a flat level only — no SVG rounded “opacity container”. `?v=52`.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell-cutout + chamber-back.

### 2026-12-02 — Add liquid levels only (same panes/tanks)
- Restored liquid behind existing glass only (`PMS #FFCC00` / `AGO #3551A5`), same pane geometry; tanks/pane sizes unchanged. Shell cutout `?v=51` for see-through glass only.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell-cutout + chamber-back assets.

### 2026-12-02 — Strip liquid + openings (metal + glass only)
- Removed all liquid layers, chamber-back, and shell cutout holes. Bay is now a single opaque photoreal shell (`stock-tank-bay-shell.png?v=50`) with glass panes and live Odoo labels only.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`.

### 2026-12-02 — Precision outer-pane glass + premium liquid
- Regenerated shell cutouts as clean AA rounded rects (`pms 160,90,355×228` / `ago 720,88,345×228`, `?v=48`) so liquid reaches the outer glass bezel with no nested inner opening; hardware (ladders/pipes) protected. Chamber-back cavities rebuilt without recessed inner-frame texture. Liquid: opaque Trinity yellow/blue base, depth gradients, dual seamless wave ribbons, glass sheen; IntersectionObserver pauses animation off-screen; `prefers-reduced-motion` respected. Odoo labels/integration unchanged.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `stock-tank-bay-shell-cutout.*`, `stock-tank-bay-chamber-back.*`.
- Screenshots: `docs/presentations/screenshots/stock-tank-fullpane-v47.png`, `stock-tank-pms-v47.png`.

### 2026-12-02 — Full glass pane liquid (no inner window)
- Removed smaller central openings; liquid fills entire outer glass panes (`pms 170,100,335×210` / `ago 725,98,330×210`, `?v=43`). Ladder/pipe pixels forced opaque in shell. Premium glass sheen + dual-wave animation; labels centred. Metal tank design preserved.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell/back assets.

### 2026-12-02 — Liquid contained inside metal (bezel + aspect)
- Liquid read as outside the tanks. Per-chamber overflow windows under a cutout shell (`pms 220,128,260×160` / `ago 790,125,255×155`, `?v=38`); chamber-back `z-index:0` so fill sits above the back wall; shell alpha keeps metal/ladders in front; stage keeps intrinsic aspect.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell/back assets.

### 2026-12-02 — Contain liquid inside metal cutouts
- Liquid was painting over the tank exterior. Punched transparent chamber holes in the shell so metal/ladders sit above liquid; recalibrated chamber boxes. Assets `stock-tank-bay-shell-cutout.webp` + `stock-tank-bay-chamber-back.webp` (`?v=31`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`.

### 2026-12-02 — Complete layered tank reconstruction (generated empty shell)
- Root cause of prior failures: using text+liquid-baked mockup crops, then covering with blur/white cards. Replaced with GenerateImage empty shell (no text/liquid), split back/front layers, SVG liquid clipped to chamber windows, live Odoo typography with no plates. No invented %/70k scale.
- Assets: `public/assets2/img/retail/stock-tank-bay-back.webp`, `stock-tank-bay-front.webp`, `stock-tank-bay-shell.webp` (`?v=30`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`.
- Screenshots: `stock-inventory-tank-bay-card.png`, `stock-inventory-tank-anim-a/b.png`.

### 2026-12-02 — Fix jumbled tank labels (double text)
- Cause: live Odoo DOM labels stacked on pristine mockup that still has baked name/qty/%. Opaque local glass plates now fully cover baked type so only one crisp label set shows (`?v=28`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, pristine `stock-tank-bay-shell.webp`.

### 2026-12-02 — Remove inpaint fog; use pristine mockup bay
- The cloudy “blurry stuff” on tank tops was OpenCV inpaint damage from wiping baked labels. Switched to a pristine mockup crop (`?v=25`) with no wipe; live Odoo labels + liquid-tint `%` cover sit on top; subtle surface wave overlay retained.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `public/assets2/img/retail/stock-tank-bay-shell.webp|.png`.

### 2026-12-02 — Restore photoreal tank bay (mockup shell + live overlays)
- Reverted the flat SVG-only bay (wrong tradeoff after asset scrub failures). Restored the photoreal mockup crop as `stock-tank-bay-shell.webp` with baked name/qty/%/scale wiped via black-hat inpaint; liquid + hardware kept.
- Layered CSS/SVG wave windows over chambers + live Odoo DOM labels (no invented %/70k). Cache `?v=24`.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `public/assets2/img/retail/stock-tank-bay-shell.webp|.png`.
- Screenshots: `docs/presentations/screenshots/stock-inventory-tank-bay-card.png`, `stock-inventory-tank-bay-1648x900.png`.

### 2026-12-02 — Premium layered SVG stock tank reconstruction
- Rebuilt Current Stock Levels as a pure layered SVG industrial bay: shared foundation → metallic shells → ellipse-clipped animated liquid (full chamber width, behind ladders) → gloss/hardware → live Odoo DOM labels.
- Removed raster shell overlays, dark/blur text patches, baked percentages, and invented 70k scales. Capacity/% omitted until authoritative capacity exists; illustrative disclaimer retained.
- Liquid animation via CSS (`si-liq-flow-a/b`, sheen, glow) with prefers-reduced-motion support; Odoo qty + L/m³ + warehouse wiring unchanged.
- Files: `src/components/staff/industrial-stock-tank.tsx`, `src/app/intelligence/retail/(home)/stock-inventory/stock-inventory.css`.
- Screenshots: `docs/presentations/screenshots/stock-inventory-tank-bay-card.png`, `stock-inventory-tank-bay-1648x900.png`, `stock-inventory-tank-bay-m3.png`.

### 2026-12-02 — Stock tanks: fix black wave blobs + in-liquid labels
- Removed broken SVG wave layer that painted black blobs under the page. Replaced with a small CSS shimmer on the liquid surface. Labels forced transparent (no white cards); live qty sits in the liquid (`?v=18`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`.

### 2026-12-02 — Access hero headline line breaks
- Forced “One connected platform” on one line and “for Trinity Energy.” on the next; tightened kicker (“One Connected Ecosystem”) closer above the headline.
- Files: `src/app/access/page.tsx`, `src/app/access/access.css`. Screenshot: `docs/presentations/screenshots/access-page-desktop.png`.

### 2026-12-02 — Single premium tank bay (no second layer)
- Removed CSS liquid-window ovals (the “smaller tanks on top”). Shell is the pristine mockup crop (`?v=14`) with integrated liquid + baked 70k scales. Live Odoo name/qty/% only, on center plates covering baked type — no duplicate scale layer.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `public/assets2/img/retail/stock-tank-bay-shell.webp|.png`.

### 2026-12-02 — Remove double-tank liquid ovals
- Root cause of “tanks on tanks”: CSS liquid ellipses sat as smaller frosted bubbles on top of the photoreal bay. Removed liquid-window layer entirely; shell is the premium mockup bay (integrated liquid kept; baked text/scales wiped) with live Odoo labels + decorative %/70k overlays only (`?v=7`).
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `public/assets2/img/retail/stock-tank-bay-shell.webp|.png`.

### 2026-12-02 — Stock tank shell visual repair
- Image generation unavailable; rebuilt empty opaque shell from mockup (text/scale wipe + hard frost fill for glass faces), liquid layered with multiply blend inside calibrated ellipses, cache-busted asset `stock-tank-bay-shell.webp?v=6`.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, `public/assets2/img/retail/stock-tank-bay-shell.webp|.png`.
- Screenshots refreshed: `docs/presentations/screenshots/stock-inventory-tank-bay-card.png`, `stock-inventory-tank-bay-1648x900.png`.

### 2026-12-02 — Exact stock tank mockup match (hybrid bay)
- Replaced flat SVG tanks with a hybrid photoreal bay: empty shell asset `public/assets2/img/retail/stock-tank-bay-shell.webp` (+ `.png`), dynamic clipped PMS/AGO liquid, live Odoo qty labels, decorative `% Full` + 10k–70k scales; illustrative disclaimer retained. No Odoo/capacity model changes.
- Files: `industrial-stock-tank.tsx`, `stock-inventory.css`, shell assets under `public/assets2/img/retail/`.
- Screenshots: `docs/presentations/screenshots/stock-inventory-tank-bay-1648x900.png`, `stock-inventory-tank-bay-card.png`, `stock-inventory-tank-bay-m3.png` (unit toggle verified).

### 2026-12-02 — Stock & Inventory hero matches shared staff plate
- Removed `.si .so-hero` height/padding overrides so Stock & Inventory uses the canonical `staff-portal-hero.css` plate (same visible hero crop as Settings / other staff pages). Content may sit lower; that is intentional.

### 2026-12-02 — Stock & Inventory corrective redesign (geometry + tanks)
- Root cause of “unstyled” look: aggressive `@media (max-width: 980px/640px)` + narrow IDE/browser panes collapsed the toolbar to 1-col and stacked tanks; CSS import moved onto the client so Turbopack always attaches `stock-inventory.css`.
- Desktop-first layout at ~1648×928: toolbar single row, 2.3fr/1fr cards (~1116×485), page fits without scroll, unified SVG tank scene (shared foundation, labels inside vessels).
- Files: `stock-inventory-client.tsx`, `industrial-stock-tank.tsx`, `stock-inventory.css`, `stock-inventory/page.tsx`; screenshot `docs/presentations/screenshots/stock-inventory-1648x928.png`.

### 2026-12-02 — Stock & Inventory mockup redesign
- Redesigned `/intelligence/retail/stock-inventory` to the approved mockup: correct `so-hero__text` hero (yellow accent + white type), floating warehouse selector (status pill, refresh, ⋮ force refresh), L/m³ toggle, industrial horizontal tank bay (shared concrete pad + hazard stripes), Stock Summary + Inventory Breakdown cards, Odoo info bar.
- Tanks are illustrative (no invented 70k/140k capacities); composition % only in breakdown. Live Odoo warehouse stock wiring unchanged.
- Files: `src/components/staff/stock-inventory-client.tsx`, `src/components/staff/industrial-stock-tank.tsx`, `stock-inventory/page.tsx`, `stock-inventory.css`.

### 2026-12-01 — SupportTicket schema: depotId + DEPOT origin
- Prisma schema was missing fields already applied by `20261201120000_depot_portal_release_support` (`SupportTicket.depotId`, `SupportTicketOrigin.DEPOT`, Depot↔ticket relation). Depot Support page crashed with `Unknown argument 'depotId'`.
- Files: `prisma/schema.prisma` (client regenerate).

### 2026-12-01 — One email, three access families
- `User.email` is no longer globally unique; uniqueness is `@@unique([email, accountType])` so one address may hold dealer + depot + internal grants, but not two of the same family.
- Invites (dealer/depot/staff/admin) only conflict on the same access family. Login and forgot-password resolve by portal → accountType. Activate/reset sync the password hash across sibling grants for that email.
- Files: `prisma/schema.prisma`, `prisma/migrations/20261201160000_user_email_account_type_unique/`, `src/lib/users/access-accounts.ts`, invite/auth/seed/bootstrap paths above.

### 2026-12-01 — Users page floating toast notices
- Invite/action notices on Users no longer sit in document flow above the invite cards (that shoved the hero-overlapping containers down and hid the notice). They are fixed top-right toasts matching the success mockup.
- Clearer depot-invite 409 copy when the email already belongs to a dealer, depot, or staff account.

### 2026-12-01 — Rutiben order cleanup (portal + Odoo)

- **Kept:** `DO-2026-000021` / Odoo `S01442` (KES 2,634,040 — 7000 PMS + 5000 AGO).
- **Deleted from portal DB:** `DO-2026-000020`, `DO-2026-000019`, `DO-2026-000017` (payments, lines, docs, receipt cascade).
- **Odoo:** cancelled payment `15916` (PEQT/2026/00989); confirmed `S01419` cancelled; cancelled leftover draft `S01312` (KES 2.19M); `S01438` already gone. Historical confirmed Rutiben sales left untouched.

### 2026-12-01 — Depot portal parity polish + Stock tanks
- `/depot` redirects to dashboard. Support: FAQ/Contact nav, ticket table + status filters, related-order picker, ticket detail via shared `SupportTicketDetail` (`backHref=/depot/support`).
- Support APIs accept dealer **or** depot (`requireDealerOrDepotApi`); `getTicketForDepot` / `listTicketsForDepot` / `addDealerReply` depot scope; attachment access includes depot tickets.
- Stock & Inventory tanks use reusable SVG `StockTankVisual` (illustrative fill, live litre labels). Implementation screenshots under `docs/presentations/depot-implementation/`.
- Local demo: `depot.manager@kpcnakuru.example` / `DepotDemo2026!` bound to KPC Nakuru; mid-funnel demo orders assigned + multi-truck transports on DO-DEMO-007.

### 2026-12-01 — Depot & Operations Portal + Staff Stock & Inventory
- Full Depot portal shell (Home, Orders, Order detail with per-truck release, Messages, Support) under `/depot/*`, warehouse-scoped via `depotOrderScope` / `canActOnDepotOrder`.
- Unified depot codes: booking `terminalDepot` prefers `LOADING_WAREHOUSES` keys (`KPC_NAKURU`…) so invite-bound managers see booked orders; legacy short codes remapped in `ensureOperationalDepots`.
- Truck release: `releaseTruckToStation` + `releaseTruckAction` marks `DealerOrderTransport.releasedAt` then advances order to `IN_TRANSIT` when all trucks are released (no Odoo stock deduction on release).
- Depot messaging: DEPOT accounts allowed in messaging authz (depot↔INTERNAL only). Support tickets gain `origin=DEPOT` + `depotId`.
- Staff **Stock & Inventory** at `/intelligence/retail/stock-inventory`: Odoo `stock.quant` on-hand for PMS/AGO via warehouse source locations; tanks are illustrative only (no invented capacities).
- Migration: `prisma/migrations/20261201120000_depot_portal_release_support`.

### 2026-12-01 — Order-process PDF redo at desktop viewport
- Replaced Cursor-pane screenshots with 1920×1080 Brave/Playwright captures so dealer/staff layouts render at full desktop width (Computer Use blocked: Accessibility + Screen Recording not granted to Cursor).
- No live payment confirm / stock receipt submit — demo orders + Pay PFI modal open only; staff Payment Review viewed without Confirm.
- Seeded PFI rows on DO-DEMO-002/003 so Needs Payment + Pay PFI CTA appear; kept waiting payment + docs on DEMO-004/005.
- Files: `scripts/capture-order-process-desktop.mjs`, refreshed `docs/presentations/screenshots/*`, rebuilt `docs/presentations/trinity-order-process.pdf`.

### 2026-11-30 — Order-process PDF presentation (localhost)
- Premium landscape PDF of the dealer → staff → depot(mock) → dealer completion order lifecycle, with one screenshot + caption per slide.
- Depot slides are static HTML mocks under `docs/presentations/mocks/` (also served from `public/presentations/mocks/`) matching dealer/staff hero/table language — no real `/depot/orders` routes.
- Capture helpers: `scripts/capture-order-process.mjs` (Playwright), `scripts/save-cdp-shot.mjs` (browser CDP fallback), `scripts/build-order-process-pdf.mjs` (PDFKit).
- Deliverable: `docs/presentations/trinity-order-process.pdf` + `docs/presentations/screenshots/01–20`.
- Local demo notes: seeded waiting payment on DO-DEMO-004 for Payment Review; document tiles on DO-DEMO-005 for booked/docs slide; depot release is mock-only.

### 2026-11-30 — Depot Manager invites on Users page
- Left invite card is now “Invite User” with a Dealer / Depot Manager segmented switch. Depot Manager invites create `DEPOT` / `DEPOT_MANAGER` users bound to an operational depot (`KPC_*` / `LAKE_OIL_NRB`), email `/depot/activate`, and appear in Users lists/filters. Staff invite card unchanged. Dealer invites preserved.
- Invite header polish: isolated `ru-invite-head` / `ru-invite-switch` classes + dedicated `retail-invite-header.css` imported from `users/page.tsx` (Turbopack was serving a stale `retail-users.css` bundle without the new rules, so the markup rendered unstyled).
- Files: `src/components/retail/retail-users-client.tsx`, `src/app/intelligence/retail/retail-users.css`, `src/lib/depots/catalog.ts`, `src/lib/depots/depot-invite.ts`, `src/app/api/retail/depots/route.ts`, `src/app/api/retail/invite/depot/route.ts`, `src/app/depot/activate/page.tsx`, `src/components/auth/activate-password-form.tsx`, `src/lib/access.ts`, `src/lib/email.ts`, `src/lib/users/resend-invite.ts`, `src/lib/users/resend-invite.db.test.ts`, `src/app/api/retail/users/route.ts`, `src/app/api/retail/users/[id]/route.ts`, `src/lib/depots/depot-invite.test.ts`.

### 2026-11-27 — All brand loaders dismiss the instant the destination is live
- Orbit/skeleton overlay and welcome splash now share content-root fingerprinting that prefers the current portal shell (so leftover login nodes cannot keep a loader up). Splash unmounts immediately when the post-login view is ready (no fade). ViewChangeLoader does not stack under the splash, watches the DOM with a MutationObserver, and flushSync-hides as soon as arrival rules pass.
- Files: `src/lib/ui/loader-content.ts`, `src/components/ui/view-change-loader.tsx`, `src/components/ui/sign-in-splash.tsx`, `src/components/ui/sign-in-splash.css`.

### 2026-11-27 — Page skeleton preview route
- Added `/dev/page-skeleton` for the under-header skeleton (`PageLoader`) and linked it from `/dev`.
- Files: `src/app/dev/page-skeleton/page.tsx`, `src/app/dev/page.tsx`.

### 2026-11-27 — Welcome splash preview route
- Added `/dev/welcome-splash` (sticky `SignInSplash preview`) and `/dev` index linking loader previews. Outside auth matcher.
- Files: `src/app/dev/welcome-splash/page.tsx`, `src/app/dev/page.tsx`, `src/components/ui/sign-in-splash.tsx`.

### 2026-11-27 — Portal orbit block sized up slightly
- Orbit stage, mark, rings, dots, and copy scale nudged up a notch after the earlier shrink.
- Files: `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Portal orbit colours fully vibrant
- Orbit beads use solid Trinity yellow `#ffcc00`, blue `#3551a5`, and red `#ed1c24` (no muted/faded tints). Title, subtitle, and brand line use full brand blue/ink instead of translucent greys.
- Files: `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Local orbit loader preview route
- Added `/dev/portal-loader` so the portal orbit (T + circling dots) can be viewed without navigating between pages. Outside auth matcher.
- Files: `src/app/dev/portal-loader/page.tsx`.

### 2026-11-27 — Portal orbit block smaller, progress sleeker
- Orbit + T stage scaled down slightly; “Preparing your workspace…” is regular weight; progress track is thinner with a softer blue→yellow fill.
- Files: `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Page skeleton fills to near viewport bottom
- Lower skeleton panel is sized from the page floor (~16px inset) with taller rows and enough of them to reach almost the bottom; page/overlay height chain no longer collapses to content height.
- Files: `src/components/ui/brand-loaders.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Welcome splash copy scaled down, progress bar sleeker
- Splash text block (brand, greeting, name, stages) is slightly smaller; the progress track is thinner with a softer blue→yellow fill so it reads lighter against the mockup.
- Files: `src/components/ui/sign-in-splash.css`, `src/components/ui/sign-in-splash.tsx`.

### 2026-11-27 — Page skeleton matches dashboard loading mockup
- Under-header skeleton copy is sentence-case “Preparing your …” (not uppercase LOADING), regular weight, compact under the nav. The lower white panel fills the remaining viewport with adaptive row count; hero/KPI proportions stay natural. Shared `PageLoader` + `preparingMessage()` cover dealer/staff/depot route fallbacks and the nav overlay.
- Files: `src/components/ui/brand-loaders.tsx`, `src/components/ui/brand-loaders.css`, `src/lib/ui/loader-routes.ts`, `src/lib/ui/loader-routes.test.ts`.

### 2026-11-27 — Welcome splash layout CSS isolated and fixed
- The mockup markup was shipping, but splash styles shared with the orbit loader file were not winning in the browser (art stacked above a dark, small-type copy column; stages vertical). Splash styles now live in a dedicated stylesheet with higher-specificity two-column rules: yellow brand + line, large Welcome back / italic name, progress bar, and horizontal stages. Orbit loader CSS is untouched.
- Files: `src/components/ui/sign-in-splash.css`, `src/components/ui/sign-in-splash.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Premium welcome splash matches the mockup
- The post-sign-in welcome screen now uses the two-column mockup: existing jumping artwork with a soft float and shadow, yellow “Trinity Retail Intelligence” heading, personalized italic name with a drawn yellow underline, indeterminate blue-to-yellow progress bar, and the three stage indicators. Skip still works by click or Esc; the orbit page-transition loader is unchanged.
- Files: `src/components/ui/sign-in-splash.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Loaders cover the wait only
- Access and login pages have no portal shell, so the overlay used to keep an empty content fingerprint and sit until the 20s timeout — long after `/depot/login` was live. Arrival now means the URL has left the start page and the route skeleton is gone; login/access count as arrived immediately. The page under any loader stays inert for the whole wait.
- Files: `src/lib/ui/loader-routes.ts`, `src/lib/ui/loader-routes.test.ts`, `src/lib/ui/loader-lock.ts`, `src/components/ui/view-change-loader.tsx`, `src/components/ui/sign-in-splash.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Portal loader drops coloured trails
- The circulating dots no longer leave coloured arcs or glow. They travel on the faint inner ring as flat Trinity yellow, red and blue, and the heading always reads “Preparing your workspace…”.
- Files: `src/components/ui/brand-loaders.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Premium portal loading animation
- The portal orbit loader keeps the yellow, red and blue dots merging into the Trinity T, and is now larger on a pure white screen with faint rings, motion trails, a slim indeterminate bar, and the Trinity Retail Intelligence signature. Contextual “Opening …” copy still follows the destination; the default reads “Preparing your workspace…”.
- Files: `src/components/ui/brand-loaders.tsx`, `src/components/ui/brand-loaders.css`.

### 2026-11-27 — Users type filter stays inside the panel
- The Active Users “All types” control was drawn wider than its box, so it ran off the right edge of the screen. It now sits in the header row with the search field.
- Files: `src/app/intelligence/retail/retail-users.css`.

### 2026-11-27 — Order sync compiles again
- A second `include` had been left outside the quotation query, and the price-freeze step had been pasted into the quotation call. Both are restored, and the place-order form is one function again.
- Files: `src/lib/orders/service.ts`, `src/lib/orders/actions.ts`, `src/components/dealer/place-order-form.tsx`, `src/app/dealer/(portal)/orders/new/page.tsx`, `src/lib/integrations/odoo/types.ts`, `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/client.ts`.

### 2026-11-27 — Driver lists lead with the most complete records
- Staff Fleet & Trucks and the dealer's Select Driver Record list now put the records with the most filled columns first, and the sparsest records last. A tie stays alphabetical by driver name.
- Files: `src/lib/orders/transport.ts`, `src/lib/orders/transport.test.ts`, `src/components/staff/fleet-trucks-panel.tsx`, `src/components/orders/order-transport.tsx`.

### 2026-11-27 — Fleet table scrolls through every driver record
- Fleet & Trucks was paging ten records at a time. The table now lists every Odoo driver record inside the same height, and the rows scroll up and down.
- Files: `src/components/staff/fleet-trucks-panel.tsx`, `src/app/intelligence/retail/platform-settings.css`.

### 2026-11-27 — Driver table matches the other settings tables
- The Assigned Truck column was still the old 4.5rem actions width, so the blue heading stopped before the label finished. The driver table now fills the same bordered shell as the other settings tables, and every heading, including Assigned Truck, sits on that blue row.
- Files: `src/components/staff/fleet-trucks-panel.tsx`, `src/app/intelligence/retail/platform-settings.css`.

### 2026-11-27 — Assigned Truck heading stays on the blue row
- The last fleet column was still the narrow actions width, so “Assigned Truck” ran off the blue header onto white. That column is now wide enough for the heading to sit inside the blue row.
- Files: `src/app/intelligence/retail/platform-settings.css`.

### 2026-11-27 — Staff fleet list reads Odoo driver records
- Fleet & Trucks no longer shows the local trucks or offers Create, Edit, or Delete. The table is the Odoo driver list: res.partner, Driver ID, Driver EPRA, Truck Details, Truck EPRA No., and Assigned Truck. A driver or truck added in Odoo appears the next time the page is opened.
- Files: `src/components/staff/fleet-trucks-panel.tsx`, `src/components/staff/platform-settings-client.tsx`, `src/app/intelligence/retail/(home)/settings/page.tsx`, `src/lib/settings/truck-actions.ts`, `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`.

### 2026-11-27 — One Add Driver Record button
- The Transportation heading no longer has its own Add button. The empty state keeps the only one, and after a record is chosen a single Add button sits above the table.
- Files: `src/components/orders/order-transport.tsx`, `src/components/orders/order-transport.css`.

### 2026-11-27 — Dealers attach driver records when they place a fuel order
- The Create Fuel Order screen now asks for one or more existing Odoo driver records before the order can be reviewed. Choosing a record fills the driver id, EPRA numbers, truck plate, capacity and linked contact from that record. The dealer does not pick a contact, a truck, or a delivery order.
- The chosen records are saved on the order as they were at that moment, and the same records are written onto the Odoo quotation's Driver - Truck Details lines so booking already has them. A delivery order is still created later.
- Files: `prisma/schema.prisma`, `prisma/migrations/20261127150000_order_transport/migration.sql`, `src/lib/orders/transport.ts`, `src/lib/orders/service.ts`, `src/lib/orders/actions.ts`, `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`, `src/components/dealer/place-order-form.tsx`, `src/components/orders/order-transport.tsx`, `src/app/dealer/(portal)/orders/new/page.tsx`, `src/app/dealer/(portal)/orders/[id]/page.tsx`, `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`, `src/app/depot/(portal)/dashboard/page.tsx`.

### 2026-11-27 — Booking shows Odoo's own reason
- A refused Odoo button was stored as "Odoo Server Error". The portal now keeps the message Odoo actually returned, such as the missing driver and truck.
- Files: `src/lib/integrations/odoo/live-client.ts`.

### 2026-11-27 — New quotations are HOD-approved and valid for a month
- A dealer order was creating a draft quotation whose valid-until date was the requested delivery date, so Odoo cancelled it the next day and it could not be booked.
- The portal now sets valid until to one month after the order and approves the quotation as HOD before it is returned.
- Files: `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`, `src/lib/orders/service.ts`, `src/lib/time/nairobi.ts`.

### 2026-11-27 — Production build no longer pulls booking code into the dealer page
- Saving a stock receipt completed an on-the-way order by importing the order service. That service reads files from disk, so the dealer page failed to compile on Vercel.
- The receipt now marks the order completed in its own save, without that import.
- Files: `src/lib/stock-reporting/stock-receipt.ts`, `src/lib/orders/service.ts`.

### 2026-11-27 — A cleared payment books the order and collects the KRA invoice
- Confirming the payment that brings an order's balance to zero now books and approves the fuel order in Odoo, posts the invoice so KRA can brand it, and stores the eTIMS invoice and sale order on that order for the dealer. The loading order and gate pass are stored with the order and held for the depot.
- The tracker step that was "Released to Depot" is now "Order booked", then the same step reads Waiting for KRA invoice, KRA invoice received, and Depot received Loading order, gate pass and sales order. Loading becomes active after that, and the depot can release the truck so the step reads On the way. Receipting that delivery in Stock Receipt completes the order.
- Staff no longer release an order to a depot. An order that is already paid shows Book order, which continues the same chain. Depot Start loading and Release to station are in place for the depot work that follows.
- Files: `prisma/schema.prisma`, `prisma/migrations/20261127120000_order_booking_kra/migration.sql`, `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`, `src/lib/integrations/odoo/client.ts`, `src/lib/orders/service.ts`, `src/lib/orders/state-machine.ts`, `src/lib/orders/internal-order-actions.ts`, `src/lib/orders/document-access.ts`, `src/app/api/orders/[id]/documents/[kind]/route.ts`, `src/components/staff/staff-order-actions.tsx`, `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`, `src/app/dealer/(portal)/orders/[id]/page.tsx`, `src/app/dealer/(portal)/dashboard/page.tsx`, `src/app/depot/(portal)/dashboard/page.tsx`, `src/lib/stock-reporting/stock-receipt.ts`.

### 2026-11-26 — Loading screen stays until the next view is on screen
- The loading cover was closing when the address changed or after a short wait, so the previous page showed again before the next one was ready. It now stays up from the click until the destination view has replaced that page, including while the route skeleton is still showing.
- Stock reporting loads the station equipment at the same time as the report, and pump lists share one lookup per request, so those pages wait on fewer round trips.
- Files: `src/components/ui/view-change-loader.tsx`, `src/lib/ui/loader-routes.ts`, `src/lib/ui/loader-routes.test.ts`, `src/lib/stock-reporting/pumps.ts`, `src/app/dealer/(portal)/stock-reporting/page.tsx`, `src/app/dealer/(portal)/stock-reporting/pump-meters/page.tsx`, `src/app/dealer/(portal)/stock-reporting/tank-dips/page.tsx`, `src/app/dealer/(portal)/stock-reporting/wet-stock/page.tsx`, `src/app/dealer/(portal)/stock-reporting/monetary/page.tsx`.

### 2026-11-26 — Stock receipts update tank openings
- Completed orders are receipted on the Stock Receipt tab (renamed from Truck Calibration Reconciliation). The dealer splits the delivered PMS and AGO across the station’s tanks, up to the quantity on the order.
- Those litres are added to today’s opening stock straight away. Tank dip sales use that updated stock minus the closing dip. Staff stock intelligence shows the same updated tank level until the dip is closed.
- Wet stock reconciliation no longer offers Match a Stock Delivery. The two remaining choices sit side by side.
- Files: `prisma/schema.prisma`, `prisma/migrations/20261126140000_stock_receipts/migration.sql`, `src/lib/stock-reporting/stock-receipt.ts`, `src/lib/stock-reporting/stock-receipt.test.ts`, `src/lib/stock-reporting/tanks.ts`, `src/lib/stock-reporting/actions.ts`, `src/lib/stock-reporting/wet.ts`, `src/lib/stock-reporting/constants.ts`, `src/components/dealer/stock-receipt-panel.tsx`, `src/components/dealer/rtt-calibration-page.tsx`, `src/components/dealer/tank-dips-form.tsx`, `src/components/dealer/wet-stock-form.tsx`, `src/app/dealer/dealer-stock-wizard.css`, `src/app/dealer/(portal)/stock-reporting/rtt/page.tsx`, `src/app/dealer/(portal)/stock-reporting/wet-stock/page.tsx`, `src/app/dealer/(portal)/stock-reporting/tank-dips/page.tsx`, `src/app/intelligence/retail/(home)/stock-reporting/page.tsx`.

### 2026-11-26 — First tank report can enter opening stock
- Tank dip opening stock was always locked, and a station with no earlier dip started at 0 L. That made tank sales, and then wet-stock variance, wrong on the first report.
- Opening stock is editable only while that tank has no submitted dip on an earlier report. After the first dip is submitted, the next report copies the previous closing and the field stays locked.
- Files: `src/lib/stock-reporting/tanks.ts`, `src/lib/stock-reporting/bulk-litre-writes.ts`, `src/lib/stock-reporting/tank-calc.ts`, `src/lib/stock-reporting/tank-calc.test.ts`, `src/components/dealer/tank-dips-form.tsx`, `src/app/dealer/(portal)/stock-reporting/tank-dips/page.tsx`.

### 2026-11-26 — Tank dip names stay on one line
- The Tank column on tank dip readings was narrow enough that “PMS Tank 1”, “PMS Tank 2”, “AGO Tank 1”, and “AGO Tank 2” wrapped onto a second line. That cell now keeps the tank name on one line.
- Files: `src/components/dealer/tank-dips-form.tsx`, `src/app/dealer/dealer-stock-wizard.css`.

### 2026-11-26 — Database saves no longer expire mid-write
- Prisma’s default transaction lasts five seconds. On the live database that is not long enough once a station has many pumps, so the save is cancelled and nothing is stored. Every transaction in the system now waits up to 15 seconds to start and 30 seconds to finish.
- Creating or adding pumps on a tank writes them in one statement, up to the 30-pump limit. Checking whether those pumps have history is two lookups, not one lookup per pump. Return-to-tank volumes and open tank details are written the same way, so a long list cannot stop halfway through.
- Files: `src/lib/prisma.ts`, `src/lib/stock-reporting/bulk-litre-writes.ts`, `src/lib/stock-reporting/pumps.ts`, `src/lib/stock-reporting/tanks.ts`, `src/lib/stock-reporting/rtt.ts`, `src/lib/settings/tank-actions.ts`.

### 2026-11-26 — Pump meter save no longer times out
- Saving metre readings updated each pump in its own database call inside one short transaction. Kabati Kitui has twelve pumps, so the transaction expired and the page showed “Could not save pump meter readings.”
- Readings for every pump are now written in one statement, and the pumps’ last closings in a second. Tank dips use the same pattern so a station with many tanks does not hit the same limit.
- Files: `src/lib/stock-reporting/bulk-litre-writes.ts`, `src/lib/stock-reporting/pumps.ts`, `src/lib/stock-reporting/tanks.ts`.

### 2026-11-26 — Meter table tank row shows the tank name only
- The pump-meter group row no longer shows the fuel pill or the pump count beside the tank. It shows the tank name, such as PMS Tank 1 or AGO Tank 2.
- File: `src/components/dealer/pump-meters-form.tsx`.

### 2026-11-26 — Thousands separators while typing
- Quantity and money fields insert commas as the number grows: 227231 shows as 227,231, and 1234567.891 shows as 1,234,567.891. The digits themselves are unchanged. Parsers ignore the commas.
- Files: `src/lib/forms/numeric-text.ts` and the litre, tank, truck, price, payment, and stock-reporting inputs that use it.

### 2026-11-26 — Numeric fields keep the exact digits entered
- Pump meter readings no longer round to four significant figures when the field is left. 227,220 stays 227,220, and 227,250 stays 227,250.
- The same rule applies to the other number boxes: the typed digits stay in the field. Saving no longer snaps litres to two or three decimal places.
- Files: `src/lib/stock-reporting/pump-calc.ts`, `src/components/dealer/pump-meters-form.tsx`, `src/components/dealer/tank-dips-form.tsx`, `src/components/staff/truck-form-modal.tsx`, `src/components/staff/staff-stock-intelligence.tsx`, `src/lib/settings/truck-compartments.ts`, `src/lib/settings/truck-actions.ts`.

### 2026-11-26 — Stock reporting follows the pumps on each tank
- Dealer meter readings list each pump under the tank that feeds it. Tank dips stay one row per physical tank. Wet stock adds the pumps on a tank and compares that total with that tank’s dip. A gain on one tank does not cancel a loss on another. Monetary expected sales use those same pump totals. Staff reconciliation shows the same tank rows.
- Stations that already have tanks no longer report leftover pumps that are not linked to a tank. Saving meters and applying RTT only total those linked pumps, so monetary expected sales follow the same litres.
- Kitanga is configured to that layout: PMS Tank 1 has four pumps, and each AGO tank has two. The old unlinked PMS 2 pump was deactivated, not deleted.
- Files: `src/lib/stock-reporting/pumps.ts`, `src/lib/stock-reporting/tank-recon.ts`, `src/lib/stock-reporting/wet.ts`, `src/lib/stock-reporting/equipment.ts`, `src/components/dealer/pump-meters-form.tsx`, `src/components/dealer/wet-stock-form.tsx`, `src/components/staff/staff-stock-reconciliation.tsx`, and the dealer and staff stock-reporting pages.
- The dev server had to be restarted after `prisma generate`, because a process started earlier did not know the pump-to-tank relation and rejected the meter page.

### 2026-11-25 — A tank can supply more than one pump
- Tank Management creates one tank and the number of pumps entered with it. Each pump is its own record, named Pump 1, Pump 2, and so on, and linked to that tank. Capacity stays the tank’s own capacity.
- The tanks table shows a Pumps badge instead of Created On. Created On remains stored. Editing can add pumps, or deactivate pumps the administrator selects. Pumps with meter history are deactivated, not deleted. Deleting a tank with history deactivates the tank and its pumps.
- Existing pumps are linked only when their key already matches a tank at the same station. No extra pumps are created for current stations. Stock reporting still uses its current screens. A pump is matched by its stored tank link, and a key such as PMS-3-P1 is no longer treated as PMS Tank 1. Stations that already have tanks or pumps are no longer refilled with the old four default pumps.
- Numeric fields across the portal accept digits only, or digits and one decimal point.
- Files: `prisma/schema.prisma`, `prisma/migrations/20261125180000_tank_pump_link/migration.sql`, `src/lib/settings/tank-actions.ts`, `src/lib/settings/tank-pumps.ts`, `src/lib/settings/stations-pricing.ts`, `src/components/staff/tank-management-panel.tsx`, `src/app/intelligence/retail/platform-settings.css`, `src/lib/stock-reporting/pumps.ts`, `src/lib/stock-reporting/rtt.ts`, `src/lib/forms/numeric-text.ts`, `src/components/forms/numeric-input.tsx`, and the numeric inputs in payment review, depot loading, pricing, orders, fleet, and stock reporting forms.
- The unconfigured Odoo client’s currency list had no return type, so `next build` failed after the payment review merge. It now returns the same currency list type as the live client.
- File: `src/lib/integrations/odoo/client.ts`.

### 2026-11-25 — Waiting payment facts share the card width
- Account, bank reference, and sent date on the Confirm Payment card each take a third of the row instead of sitting together on the left. The bank name and account number stay on one line; the number is set smaller so it fits.
- File: `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-25 — Review payment pulses while a payment is waiting
- The staff Review payment button uses the same gold glow and pulse as the dealer Pay for this PFI button. It only renders when a payment is waiting to be confirmed.
- File: `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-25 — Receipt dropdowns keep the arrow beside the value
- Currency and Journal keep the choice on the right with the other mapping rows, and the dropdown arrow sits immediately to the right of that value.
- Files: `src/components/staff/payment-review-editor.tsx`, `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-25 — Receipt mapping fields can be edited before confirm
- Amount, currency, bank reference and journal can be changed on the receipt page. Internal transfer stays No, payment type stays Receive, the customer stays the dealer who paid, the date stays the day the receipt is created, and the method stays Manual. The company bank account follows the journal. The left payment details follow those choices.
- Confirming from this page, once automatic receipting is on, posts this payment even if it was submitted while receipting was off. The switch itself stays off until `ODOO_PAYMENTS_LIVE=1`.
- Files: `src/components/staff/payment-review-editor.tsx`, `src/app/intelligence/retail/(home)/orders/[id]/payment/page.tsx`, `src/lib/orders/receipt-preview.ts`, `src/lib/orders/service.ts`, `src/lib/orders/internal-order-actions.ts`, `src/lib/integrations/odoo/live-client.ts`, `src/lib/integrations/odoo/types.ts`, `src/lib/integrations/odoo/client.ts`.

### 2026-11-25 — Payment review type matches the receipt mockup
- On the payment review page, only the payment amount stays bold. The other payment rows and the Odoo mapping values use a regular weight, with labels in a quiet column and the mapping rows evenly spaced.
- File: `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-25 — View-change loader no longer updates state inside useInsertionEffect
- Next writes the new address from `useInsertionEffect`. The loader was hiding itself in that same turn, which React reports as “useInsertionEffect must not schedule updates.” The hide now runs on the next microtask.
- File: `src/components/ui/view-change-loader.tsx`.

### 2026-11-25 — Payment review page
- Review payment on an order now opens a full Payment Review & Accounting Receipt page. The small review modal is no longer the review step. Cancel and Back return to the order without changing the payment. Flag payment stays on the page.
- The mapping table is the same account.payment preview the existing writer would send: inbound customer receipt, the payment amount (not the PFI total), the journal and company bank account for the account the dealer paid, and the dealer’s bank reference in Odoo’s `ref` field. Equity and KCB stay on their own journals.
- Automatic receipting stays off. Live Odoo is connected, and `ODOO_PAYMENTS_LIVE` is not set, so confirming still updates Trinity only and says so. No Odoo payment is created from this page while that switch is off.
- Files: `src/app/intelligence/retail/(home)/orders/[id]/payment/page.tsx`, `src/lib/orders/receipt-preview.ts`, `src/components/staff/staff-order-actions.tsx`, `src/components/staff/pending-submit.tsx`, `src/lib/orders/actions.ts`, `src/lib/orders/internal-order-actions.ts`, `src/lib/orders/service.ts`, `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`, `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-25 — Staff order tracking and staff actions match the approved layout
- The order details page keeps the same two panels over the hero. Order Tracking is about 69% of the row and Staff Actions about 31%, and both cards share one height.
- The tracker uses the six live stages, with blue checks, a yellow current step, and pending steps. Confirm Payment shows the amount, method, and three payment facts, and Review payment opens the existing confirm and flag step instead of receipting from the card.
- Release to Depot stays locked until payment is confirmed, then uses the existing depot release.
- Files: `src/app/intelligence/retail/(home)/orders/[id]/page.tsx`, `src/components/staff/staff-order-actions.tsx`, `src/app/intelligence/retail/staff-orders.css`.

### 2026-11-24 — Laptop layouts match the 13.3-inch screen
- Shorter laptop windows were cropping the forecourt hero and shrinking type. Hero height, type, and spacing now follow width only, so a short 14-inch window keeps the same photo crop as the 13.3-inch Mac.
- Orders, Analytics, Messages, Support, stock reporting, dealer dashboard, and the other laptop pages keep that Mac column layout down to tablet width. They stack at 1024px and below, as before.
- Files: `src/styles/responsive-tokens.css`, staff orders/analytics/home/support/stock/users/settings CSS, dealer dashboard/support/stock CSS, messaging, note taker, order tracking.

### 2026-11-24 — Activation page photo panel fills the left side
- Staff and dealer set-password pages were leaving the forecourt photo as a short block, with empty space under it. The panel now fills the left half on laptop widths, the same way the access and login pages do, and the caption sits at the bottom of that photo.
- File: `src/app/intelligence/login/login.css`.

### 2026-11-23 — Branded workspace loading screen
- Route transitions under the dealer portal, staff retail shell, modules home, note taker, presentations, admin, and the depot app use a pale Trinity loading scene (rotating blue/yellow ring, official T mark, indeterminate bar, dotted paths) instead of the grey skeleton cards. Nested routes (an order, a stock-reporting step, a ticket, a note, a deck) share that screen. Settings tabs and the dealer Orders views (Needs Payment, PFIs, Deliveries) do too. Sign-in screens do not.
- The same scene now appears the moment a click asks for a different view inside a page: station filters, stock-reporting sections, period and date changes, and any other link or in-page navigation that loads a new view. It stays up until that view is committed, including on dealer, staff, and depot. Hover prefetches do not show it. Typing in a field does not show it.
- The yellow and blue waves along the bottom are gone. The scene is visible on the first paint; the old 150ms wait is gone.
- New depot pages belong in `src/app/depot/(portal)/` so they pick this up. The address stays `/depot/...`.
- The real portal header stays in the layout, above the scene. Reduced-motion shows a static frame.
- Files: `src/components/ui/trinity-workspace-loader.tsx`, `trinity-workspace-loader.css`, `view-change-loader.tsx`, `route-loading.tsx`, `src/app/layout.tsx`, dealer/staff/admin/depot `loading.tsx`, settings page, `public/assets2/img/trinity-mark.svg` (T cropped from the official logo artwork).

### 2026-11-23 — Pay PFI: M-PESA marked coming soon
- The M-PESA method tile in the Pay PFI modal is no longer selectable. It uses the same dashed “Coming soon” treatment as Bank transfer. Manual payment stays the way to pay.
- File: `src/components/dealer/pay-pfi-panel.tsx`, `pay-pfi-panel.css`.

### 2026-11-23 — Faster portal navigation
- JWT user re-check is cached for 45s (slim select, no password hash). `getSession` is request-cached. Session refetch is every 60s, not on window focus. Password reset/activate clears that cache immediately.
- Route `loading.tsx` skeletons for staff retail, dealer portal, modules home, note taker, and presentations so a click paints before Neon returns.
- Staff home uses counts/groupBy for transit litres and missing reports, and a slim monthly sales select. Dealer dashboard/orders/layout select only the columns they render; the dashboard loads one conversation. Settings loads the open tab only (tab clicks navigate). Stock reporting loads period + station reports together and skips intelligence/monetary unless that section is open.
- Files: `src/lib/auth.ts`, `src/lib/session.ts`, `src/components/providers/auth-provider.tsx`, `src/components/ui/route-loading.tsx`, portal `loading.tsx`, staff home, dealer dashboard/orders/layout, `dealer-views.ts`, `messaging/service.ts`, settings page + client, stock-reporting page, reset/activate routes, this changelog.

### 2026-11-23 — Accessibility menu: Inter font, drop Readable font, Trinity polish
- Panel uses Inter + navy/gold Settings-like chrome (icon well, gold top rule, segmented sizes, card switches).
- Removed Readable font toggle/CSS/`data-a11y-font` (legacy attribute cleared on apply/head script).
- Files: `accessibility-menu.tsx/css`, `preferences.ts` (+ tests), `accessibility.css`, `stylesheet.test.ts`, this changelog.

### 2026-11-18 — Stations toolbar rules + Actions column shell fill
- Removed both horizontal rules around the Stations search/filter toolbar.
- Fixed Stations table shell so header tint and row backgrounds reach the Actions column (wider Actions col, cell-level backgrounds instead of `tr` backgrounds that stop short when scrolling). Files: `platform-settings.css`, `platform-settings-client.tsx`.

### 2026-11-18 — Stations Dealer Prices alignment
Fuel continuation rows end on Dealer Prices, so `td:last-child { text-align: center }` (meant for Actions) was centering every other price. Scoped Actions centering to `th:last-child` + `.ps-station-block > td:last-child` and forced `.ps-num` left-align. File: `platform-settings.css`.

### 2026-11-17 — Platform Settings fluid laptop scale (`--ps-*`)
Wired Settings chrome (nav, panels, filters, stats, buttons, modals, premium tables, fleet 5-row viewport) to Settings-scoped `--ps-*` aliases over `--tri-*`. Added compact-width / short-height / large-desktop MQs inside `platform-settings.css` only—no page zoom. Files: `src/app/intelligence/retail/platform-settings.css`, this changelog.

### 2026-11-17 — Stations fuel badge column alignment
- **Why:** PMS/AGO pills looked staggered because continuation-row Fuel cells used different left padding than the primary row.
- **Files:** `platform-settings.css` (matched Fuel-column padding; equal badge min-width).

### 2026-11-17 — Activity view icon + Stations Transport Margin header
- **Why:** Free Activity Logs column space (eye-only action); keep “Transport Margin” on one line with “(KES/L)” below via column respacing.
- **Files:** `activity-logs-panel.tsx`, `platform-settings-client.tsx` (colgroup + `ps-th-stack__title`), `platform-settings.css`.

### 2026-11-17 — Shared premium settings tables + activity WHEN format
- **Why:** Align Stations, Tanks, and Activity Logs tables with Fleet premium card styling; Activity WHEN uses comma between date and time (`17 Nov 2026, 17:45`).
- **Files:** `platform-settings.css` (shared `.ps-table-wrap` / `.ps-table` premium shell), `activity-logs-panel.tsx` + `tank-management-panel.tsx` (`formatWhen`).

### 2026-11-17 — Fleet actions ⋮ menu + premium table polish
- **Why:** Match Stations & Pricing actions pattern (dots only → Edit Truck / Activate|Deactivate / Delete) and lift Fleet table visuals to Trinity premium styling.
- **Files:** `fleet-trucks-panel.tsx` (portal `sp-actions-menu`, remove inline Edit + status modal), `platform-settings.css` (ft-table card, header, zebra/hover, status chips, truck icon wells).

### 2026-11-17 — Fleet table 5-row viewport + nav height match
- **Why:** Fleet & Trucks table should show a fixed 5-row-tall viewport with internal scroll; left settings nav should match the right panel height.
- **Files:** `platform-settings.css` (`.ft-table-wrap` fixed thead+5-row height/overflow; workspace `:has(.ft-filters)` nav stretch).

### 2026-11-17 — Transport company as free-text name
- **Why:** Create Truck should let staff type the logistics company name instead of picking a dealer-seeded dropdown (e.g. BEEKEY).
- **Files:** `truck-form-modal.tsx` (plain text field), `truck-actions.ts` (upsert `TransportCompany` by name), `fleet-trucks-panel.tsx` / settings page / `platform-settings-client.tsx` (drop company list prop), `fleet-trucks.ts` (stop dealer auto-seed).

### 2026-11-17 — Create Truck modal + compartment management
- **Why:** Redesign Create/Edit Truck to match mockup (transport company, plates, capacity L/m³, driver, dynamic compartments with auto final allocation) and persist normalized compartments.
- **Files:** `prisma/schema.prisma` (`TransportCompany`, `FleetTruckCompartment`, optional dealer/station, `driverId`), `prisma/migrations/20261117180000_fleet_truck_compartments/`, `truck-compartments.ts` (+ test), `truck-actions.ts`, `fleet-trucks.ts` / `fleet-truck-types.ts`, `truck-form-modal.tsx`, `fleet-trucks-panel.tsx`, `platform-settings-client.tsx`, settings page, `platform-settings.css`, `prisma.ts` (delegates + schema stamp + lazy Proxy so Turbopack cannot keep a pre-generate client), `package.json` (unit test).

### 2026-11-17 — Fleet & Trucks empty-state redesign
- **Why:** Match premium Fleet empty mockup (illustration, copy, dual empty vs filtered states) while keeping filters/stats/create flow.
- **Files:** `fleet-trucks-panel.tsx` (`FleetEmptyIllustration` SVG; absolute empty → Create Truck; filtered empty → Clear Filters), `platform-settings.css` (ft-empty wash/art, taller aligned filters, circular stat icons).

### 2026-11-17 — Tank Create/Edit modal visual polish
- **Why:** Create/Edit Tank popups looked uneven (label weight, input/select height mismatch, generic icon).
- **Files:** `tank-management-panel.tsx` (structured `tm-field` form, premium icon wells, fuel icons, delete head), `platform-settings.css` (`tm-modal__form` / field controls at 2.55rem, bold navy labels, fuel opt polish).

### 2026-11-17 — Staff SSR station list dealer chip polish
- **Why:** Long dealer names wrapped to 2–3 lines in the left Stations list.
- **Files:** `staff-stock-reconciliation.tsx` (`.ssr-station__dealer-name` wrap), `staff-stock-reporting.css` — single-line name, horizontal scroll, smaller yellow name vs blue DEALER kicker.

### 2026-11-17 — Tank Management is system-wide tank source of truth
- **Why:** Stock reporting was auto-seeding 2 PMS + 2 AGO tanks (and reactivating/overwriting capacity) via `ensureStationTanks` + `defaultTankDefinitions`, fighting Platform Settings.
- **Fix:** `ensureStationTanks` only returns active `StationTank` rows; no create/reactivate/overwrite. Tank dips refuse to start with zero configured tanks. Open draft readings sync capacity/label from settings; stale inactive keys dropped. Dealer SSR labels use `loadActiveTankEquipment`.
- **Files:** `stock-reporting/tanks.ts`, `equipment.ts`, dealer stock-reporting pages, changelog.
- **Still separate:** Pump defaults/`ensureStationPumps` (not tanks). Historical closed-report tank reading snapshots stay as recorded.

### 2026-11-17 — Settings dealer prices drive orders / PFI / Odoo
- **Why:** Stop using the hardcoded Finance list; PMS/AGO unit prices come only from Stations & Pricing calculated dealer prices.
- **Files:** `dealer-prices.ts` (DB `StationFuelPrice` + EPRA formula; async loaders + map), `stations-pricing.ts` (drop Finance field), `orders/service.ts`, `pfi-document.ts`, `live-client.ts`, dealer dashboard + place-order page/form, `dealer-prices.test.ts`, `pfi-issue.db.test.ts` (seed margins for kitale), changelog.
- **Behaviour:** No configured margins → null price → order estimate / PFI / quotation blocked for that fuel.

### 2026-11-17 — Dealer price truncate to 6 dp (no round)
- **Why:** Final dealer price must chop at 6 decimals, not round (e.g. …0741 → …0740).
- **Files:** `stations-pricing.ts` (`truncateTo6Decimals` + `dealerPriceFromParts`), `platform-settings-client.tsx` (preview uses same helper). Dealer price is computed on read — existing saved margins/base recalculate automatically on refresh.

### 2026-11-17 — Dealer price ex-VAT label
- **Why:** Make clear the calculated dealer price excludes 8% VAT.
- **Files:** `platform-settings-client.tsx` (modal calc note + column header), `platform-settings.css` (`.sp-calc__note`), changelog.

### 2026-11-17 — Dealer price formula ÷ 1.08 (6 dp)
- **Why:** Final settings dealer price is ex-VAT: (EPRA/base − dealer margin − transport margin) / 1.08, truncated to 6 decimals.
- **Files:** `stations-pricing.ts` (`dealerPriceFromParts`), `platform-settings-client.tsx` (live preview + table/CSV display at 6 dp), changelog.

### 2026-11-17 — Stations & Pricing Edit/Delete modals + actions menu
- **Why:** Replace inline row edit with premium Edit Station modal + Delete confirmation; ⋮ menu with icons/divider; portal so menu is not clipped by table overflow.
- **Files:** `platform-settings-client.tsx` (portal menu, edit/delete modals, toast, unsaved discard), `platform-settings.css` (sp-actions-menu, sp-edit-*, danger btn), `station-actions.ts` (require base price; delete still blocks on orders/trucks/stock reports; tanks/pumps cascade), changelog.
- **Pricing:** Calculated dealer price = (base − margins) / 1.08 at 6 dp (null margins stay empty, not zero). Dealer org read-only. Audit: `STATION_PRICING_UPDATED` / `STATION_DELETED`. Auth: `settings.act`.

### 2026-11-17 — Stations & Pricing drop Tanks column
- **Why:** Tank Management tab owns tanks; free column space for pricing fields.
- **Files:** `platform-settings-client.tsx` (remove Tanks col + expand row; widen remaining cols), `platform-settings.css` (fuel-split border selectors), changelog.

### 2026-11-17 — Stations & Pricing inline edit + dealer price column
- **Why:** Staff need to set dealer/transport margins against EPRA base in-table (no edit popup), see computed dealer price, and use a ⋮ menu for Edit / Delete station.
- **Schema:** `StationFuelPrice` (`basePriceKes?`, `dealerMarginKes?`, `transportMarginKes?` per station×PMS/AGO); migration `20261117140000_station_fuel_prices`.
- **Files:** `stations-pricing.ts` (EPRA base + saved margins + `dealerPriceKes = base − margins`), `station-actions.ts` (`updateStationPricingAction`, `deleteStationAction`), `platform-settings-client.tsx` (inline row edit, ⋮ menu, Dealer Prices column; Add Station modal kept), `platform-settings.css` (menu + inline inputs), `prisma.ts` delegate, changelog.
- **Behaviour:** Base defaults to EPRA; saving a base equal to EPRA clears the override so monthly EPRA updates still apply. Dealer/org, tanks, fuel badges stay read-only. Delete blocked when orders, trucks, or stock reports exist. Settings dealer price does **not** yet replace Finance ex-VAT quotation prices.
- **Fix:** Stale Prisma HMR client rejected `include.fuelPrices` — freshness check now also verifies Station DMMF has `fuelPrices`; restarted `npm run dev`.

### 2026-11-17 — Platform Settings sidebar nav stack + larger icons
- **Why:** Captions sat inline beside titles; icons felt small vs text.
- **Files:** `platform-settings-client.tsx` (nav copy wrapper + icon 22px), `platform-settings.css` (`.ps-nav__copy` column; title/desc `display:block`; icon well stretches to text block height, wider ~3rem).
- **Follow-up:** Nav column stretches to match right panel height (`align-items: stretch`). Removed General Configuration from sidebar — four tabs ending at Activity Logs (`?tab=system` still renders environment/settings if deep-linked). Panel header icon (`.ps-panel__ico`) stretches to match heading+caption height. Stations table: stacked `(KES/L)` under price headers; full-width station separators; fuel sub-row padding fixed so AGO aligns under PMS. Station/dealer/tanks/actions cells vertically centered in PMS–AGO rowspan; table wrap scrolls (~6 rows visible, sticky header) for remaining stations.

### 2026-11-17 — Tiny system-wide root scale bump (~5%)
- **Why:** Fluid laptop pass left rem UI a tad too minute; raise density slightly without per-module CSS or page zoom.
- **File:** [`src/styles/responsive-tokens.css`](src/styles/responsive-tokens.css) — all `--tri-root-font` clamps (default + short-height + compact/mid/large/xl).
- **Verified calc:** 1280→~13.4px (+5.1%), 1512→~16.1px (+5.9%), 1920→~18.1px (+5.1%). Rem type/spacing/chrome scales; hero vw/px caps unchanged.

### 2026-11-17 — Platform Settings Activity Logs Phase 4
- **Why:** Fourth settings module matching Activity Logs mockup; real `ActivityLog` audit feed with filters/stats/export/detail modal.
- **Files:** `activity-present.ts`, `activity-log-types.ts`, `activity-logs.ts`, `activity-actions.ts`, `activity-logs-panel.tsx`, settings page wiring, `platform-settings.css` (al-*), admin activity redirect, modules/home links → `?tab=activity`.
- **Wired:** Date/user/module/action/station filters; server-side pagination; KPI aggregates; CSV export (capped 10k, formula-safe); View Details modal with sanitized meta; `activity.view` gating.
- **Instrumentation added:** `STATION_*`, `TANK_*`, `TRUCK_*` via settings server actions (existing `logActivity` reused).
- **Check:** `tsc --noEmit` OK. Authenticated visual pass vs mockup not run (login required).

### 2026-11-17 — Platform Settings Fleet & Trucks Phase 3
- **Why:** Third settings module matching Fleet & Trucks mockup; Create Truck as centered modal (not side panel).
- **Schema:** `FleetTruck` + `FleetTruckStatus` enum (`ACTIVE` / `MAINTENANCE` / `INACTIVE`); migration `20261117120000_fleet_trucks`. Applied locally via `prisma db push`.
- **Files:** `fleet-trucks.ts`, `truck-actions.ts`, `fleet-trucks-panel.tsx`, settings page + `platform-settings-client.tsx`, `platform-settings.css` (ft-*), changelog.
- **Wired:** Dealer/station/status/search filters; filtered KPI cards; full-width table + pagination; Create/Edit modals; status change + deactivate/delete (soft-deactivate when registration appears on orders); TRK-NNN auto-numbering with unique retry; `settings.act` gating.
- **Check:** `tsc --noEmit` OK. Authenticated browser visual pass not run (login required).

### 2026-11-17 — Platform Settings Tank Management Phase 2
- **Why:** Second settings module matching approved Tank Management mockups; Create Tank as centered modal overlay (not side panel).
- **Files:** `src/components/staff/tank-management-panel.tsx`, `src/lib/settings/tank-actions.ts`, `src/lib/settings/stations-pricing.ts` (tanks + `createdAt`, active tankCount), `platform-settings-client.tsx` (nav labels + panel), `platform-settings.css` (tm-* styles), `docs/local-wip-changelog.md`.
- **Wired:** Station selector from real stations; Total/PMS/AGO stats; Tanks + Station Details tabs; full-width tank table; Create/Edit/Delete modals with backdrop blur; auto-name `PMS/AGO Tank N` via `nextTankIdentity` (max index incl. inactive + 1, unique retry); soft-deactivate when readings/RTT/lastClosing; `settings.act` gating.
- **Nav labels:** Tank Management, Fleet & Trucks, General Configuration (placeholders for fleet still).
- **Check:** `tsc --noEmit` OK. Visual browser login not available in this pass — CSS/layout matched to Mockup 1 + modal form from Mockup 2.

### 2026-11-17 — Platform Settings (Stations & Pricing) Phase 1
- **Why:** Replace dark Executive System Settings with Staff Portal Platform Settings mockup; Stations & Pricing first.
- **Route:** `/intelligence/retail/settings` (StaffPortalShell). Legacy `/intelligence/admin/settings` redirects to `?tab=system`.
- **Files:** `platform-settings.css`, `(home)/settings/page.tsx`, `platform-settings-client.tsx`, `lib/settings/stations-pricing.ts`, `lib/settings/station-actions.ts`; nav/modules/middleware/`canAccessRetail` updates.
- **Wired:** Real stations/dealers/tanks from Prisma; EPRA base prices + Finance dealer unit prices; search/filters/pagination/CSV export; tank expand; Add/Edit station (`settings.act`); System tab preserves Environment + Stored Settings; Activity links to existing admin activity.
- **Gaps:** Dealer/transport margins not in DB (show —); Tanks/Trucks modules placeholder; no dedicated margin edit API.

### 2026-11-17 — Staff Support KPI cards sleeker
- Slightly shorter cards (`min-height` ~4.65rem), tighter padding; smaller icon wells, value, labels, and Create CTA to match.

### 2026-11-17 — System-wide fluid laptop scale
- **Why:** Same UI density across laptop widths — denser on ~13–14", baseline at ~1512px, roomier on 16"+ / 1920; no page zoom.
- **Root:** [`src/styles/responsive-tokens.css`](src/styles/responsive-tokens.css) — `--tri-root-font` uses px+vw only (no circular rem); compact / mid / large / xl + short-height MQs. Verified: 1280→~12.8px, 1512→~15.3px, 1920→~17.1px.
- **Px chrome → rem:** dealer topbar/controls/metrics (`dealer-portal.css`); messaging panes/avatars/composer (`messaging.css`); stock-wizard type/padding (`dealer-stock-wizard.css`); place-order + order-tracking key chrome.
- **Support clamps:** staff Support titles/KPI/ref use `--tri-font-*` rem tokens (no rem+vw double fluid). Dealer Support already rem-based.
- **Staff shell:** already rem (`staff-portal.css`). Depot reuses dealer portal shell.
- **Check:** `tsc --noEmit` OK; CDP root font at 1280/1512/1920.

### 2026-11-17 — Staff Support 3-col workspace pixel refinement
- **Why:** Match approved Dealer Support Dashboard mockup for the ticket workspace only (hero/KPIs frozen). Fix squeezed table h-scroll, segmented selected-row borders, oversized left/right density, wrapped tabs, clipped Update Ticket.
- **Files:** `src/app/intelligence/retail/staff-support.css`, `src/app/intelligence/retail/(home)/support/page.tsx`, `src/components/staff/staff-support-compose.tsx`, `docs/local-wip-changelog.md`
- **Changes:** ~18/49/33 grid; denser status nav + filters; `table-layout: fixed` + colgroup; continuous `#FFCC00` selected row; soft Critical pill; compact right header/tabs/composer/assign (flags row + Send Reply; assign+priority+Update on one row where space allows).
- **Follow-up:** Selected row is a full-bleed yellow band (left `#FFCC00` accent only — no side borders / rounded enclosure). Larger `Tickets (n)` title. Right ticket header: dealer + date inline with icons; subject as small caption under ref; status pill pushed right (blue + opacity); removed empty-conversation hint. Dropped row ⋮ actions; proportional % col widths + equal cell padding; shared yellow `sup-heading-ico` on Tickets heading + right ticket header.

### 2026-11-16 — Dealer ticket detail premium redesign
- Files: `support/tickets/[id]/page.tsx`, `support-ticket-detail.tsx`, `dealer-support.css`.
- Ticket-specific hero (no Place Order / Pay PFI); conversation-first workspace with overview, progress, original request, attachments; reply composer preserved (reply attachments not in API — icons hint only).
- No fabricated staff replies; progress mapped from real status/timestamps.

### 2026-11-16 — Support hero forecourt image restore
- Re-assert `.ds .ds__hero` forecourt plate in `dealer-support.css` (lighter left haze, cache-bust `?v=6`) so Support never renders as solid navy.

### 2026-11-16 — Support nav selected accent
- Selected sidebar items: solid `#FFCC00` curved left accent + soft yellow fill; Raise CTA stays solid yellow.

### 2026-11-16 — Dealer My Tickets mockup + submission flow
- Files: `support-centre.tsx`, `dealer-support.css`, `dealer-portal-hero.css`.
- Removed standalone post-submit success screen; successful create returns to My Tickets with dismissible flash + yellow row highlight (session-only).
- My Tickets redesigned toward mockup: hero copy, Raise CTA first in nav, yellow status tabs (+ Resolved), header search, compact table/actions/pagination, Support at a Glance + What Happens Next aside.

### 2026-11-16 — Raise Ticket: related ref + attachments stacked full width
- `.ds__attach-row` is a single column so Related reference and Attachments each span the form width.

### 2026-11-16 — Full-hit dropdowns + one-line raise-ticket identity
- Select wrappers (dealer support/orders, place-order chevron, staff Users/Support filters, SSI modal) use absolute full-area `<select>` / pointer-events-none icons so the chevron and entire control open the menu.
- Raise Ticket identity cards: single-line values with ellipsis (`dealer-support.css`).

### 2026-11-16 — Support tickets header inline with search
- Files: `support/page.tsx`, `staff-support.css`. Title + caption stay left; search fixed ~14rem on the same row; smaller caption; wrap only below 820px.

### 2026-11-16 — Support UI refinement pass
- Files: `staff-support.css` only (hero/KPIs/logic untouched).
- Wider middle / narrower right (`minmax(17.5rem,18.75rem) / 1.95fr / minmax(20.5rem,1fr)`); more sidebar + tickets-header padding; filter/search radius ~11–12px with Trinity Blue focus; selected status + count badge + Apply/Create CTAs use exact `#FFCC00` / rgba tints; empty-state spacing tightened.

### 2026-11-16 — Support empty/populated workspace fidelity
- Three columns stretch to equal height (~18/53/29); empty state centers middle/right content; no auto-select of first ticket.
- Distinguishes system-empty vs filter-empty vs populated table; Create CTA + pagination footer match Attachment 2.

### 2026-11-16 — Support KPI cards match mockup
- Stat cards use larger square icon wells (not circles) with semantic colors; Create Internal Ticket is a yellow button inside a white card.

### 2026-11-16 — Staff Support page mockup correction
- Rebuilt Support workspace below the shared hero to match Dealer Support Tickets mockup: KPI icons/colors, Create Internal Ticket as yellow CTA inside white card, denser 18/46/36 three-column layout, status pills, compact filters, embedded search, richer empty states, conversation avatars, status dropdown, Assign/Priority/Update footer.
- Added `StaffSupportCompose` (markdown-marker toolbar; plain-text backend) and `StaffSupportStatusSelect`.
- Hero/header untouched. Staff attachment upload still not wired (controls disabled with hint).

### 2026-11-13 — Dealer hero copy sits lower + nowrap removed
- Reduced dealer hero bottom padding so the text block sits a little lower (closer to overlapping cards) on every dealer page.
- Dashboard hero `h1` no longer `white-space: nowrap` (long org names looked oversized on wide production screens).
- Note: hero type reduction/alignment ships in `main` (#70 via `dealer-portal-hero.css`); if production still shows the old large type, redeploy / hard-refresh — local already matches `origin/main`.

### 2026-11-13 — Hero text block type bump (staff → dealer)
- Staff hero copy nudged up slightly (eyebrow ~0.875rem, title `clamp(1.85rem, 2.85vw, 2.55rem)`, sub ~1.12rem) in `staff-portal-hero.css`.
- Dealer `dealer-portal-hero.css` locked to the same final sizes on every portal page.

### 2026-11-13 — Restore Inter (drop Century Gothic)
- Site-wide font back to **Inter** (Google Fonts link in root layout + `--font-sans` / portal stacks). Removed `century-gothic.css` import; Adventor/@font-face no longer used.

### 2026-11-13 — Remove dealer header search
- Dropped the topbar “Search orders…” input from `DealerShell` (page-level order search / shortcut still available where present).

### 2026-11-13 — Dealer hero = staff pin-point plate
- Copied staff `staff-portal-hero.css` plate onto every dealer portal page: same asset (`trinitynrg-forecourt-at-sunset.png?v=5`), cover @ `42% 30%`, left haze gradient, `--tri-hero-height-capped`, padding, gold bar copy.
- New `src/app/dealer/dealer-portal-hero.css`; imported from portal layout + each page CSS entry so it wins over legacy per-page crops.
- Removed divergent dealer img/veil crops (`DealerHeroMedia` now no-op / hidden).

### 2026-11-13 — Staff home accents: blue/yellow only
- KPI/panel/card top highlights + matching icons use Trinity blue or yellow only (no purple/slate/amber accents).

### 2026-11-13 — Staff account menu above hero
- Header overflow visible + higher z-index so Sign out dropdown isn’t clipped behind the hero.

### 2026-11-13 — Orders preview meta type smaller
- Order Tracking preview detail lines (dealer/station/date/products/value) stepped down to `--tri-font-sm`.

### 2026-11-13 — Staff header: name + account menu like dealer
- Keep First Name Last Name visible beside avatar (was hidden under 1500px); Sign out / Change password menu on chevron.

### 2026-11-13 — Century Gothic actually loads in-browser
- Self-hosted TeX Gyre Adventor OTFs as `@font-face "Century Gothic"` (`public/fonts/century-gothic/`, `src/styles/century-gothic.css`) so the face renders even when the proprietary font isn’t installed.
- Prefer `local(Century Gothic)` when present; otherwise Adventor (GUST/OFL).

### 2026-11-13 — Staff heroes: copy nudged right
- Shared hero text block `margin-left` nudged right a little on every staff page.

### 2026-11-13 — Staff heroes: type bump (more than a tad)
- Shared hero eyebrow / title / sub stepped up again (`staff-portal-hero.css`).

### 2026-11-13 — System font → Lexend Deca
- Replaced Inter with **Lexend Deca** site-wide (Google Fonts variable `wght@100..900`, `--font-sans`, CSS stacks).

### 2026-11-13 — System font note + softer bold weights
- Softened bold one step everywhere in CSS: 700→650, 750→700, 800→750, 900→800; Tailwind `font-bold`/`extrabold`/`black` + `b`/`strong` match.

### 2026-11-13 — Staff heroes: slight type bump again
- Eyebrow / title / sub nudged up another small step in `staff-portal-hero.css`.

### 2026-11-13 — Staff heroes: lift copy + slight type bump
- Increased hero bottom padding so copy sits a bit higher above cards; eyebrow/title/sub nudged up one step.

### 2026-11-13 — Staff heroes: lower copy + Messages overlap
- Hero copy `align-items: flex-end` so text sits just above overlapping cards on all staff pages.
- Messages workspace: stronger negative margin (beats `.so-wrap`) so columns tuck into the hero like other tabs.

### 2026-11-13 — Staff heroes: slightly smaller type
- Shared `staff-portal-hero.css`: eyebrow / title / sub stepped down a notch on every staff page.

### 2026-11-13 — Payment Summary columns even width
- Amount Paid / Due / Order Total use equal `1fr` columns across the card.

### 2026-11-13 — Fluid laptop scale across staff UI
- Widened `--tri-root-font` (tighter on ~13–14" / short height; larger on 16"+ / 1800+).
- Staff Orders + portal shell/hero + remaining staff retail CSS: major type → `--tri-font-*`, chrome `px` → `rem`, card radius/gutters on `--tri-*` (no page zoom).
- Files: `responsive-tokens.css`, `staff-orders.css`, `staff-portal.css`, `staff-portal-hero.css`, `staff-home.css`, `staff-stock-reporting.css`, `retail-users.css`, `staff-support.css`, `retail-analytics.css`, `retail-messaging.css`, `retail-portal.css`, `retail-orders.css`.

### 2026-11-13 — Order Activity under Documents, base = Payment base
- Activity top sits under Documents; right column height matches left (Payment base); timeline scrolls inside.
- `StaffOrderDetailGrid` measures left column height onto the side column.

### 2026-11-13 — Documents: PFI title/issued stay one line
- Doc name + sub use nowrap/ellipsis so Pro Forma Invoice (PFI) and issued line don’t wrap taller.

### 2026-11-13 — Order detail cards: trim Order Details, roomy dealer rows
- Dropped dealer reference, notes, and line prices from Order Details.
- Dealer & Station rows get more vertical padding; both cards stretch to equal height.

### 2026-11-13 — Progress connectors: gap before circles
- Staff detail + shared rails leave a clear gap between connector lines and stage dots (premium look).

### 2026-11-13 — Order detail progress: larger + centered across width
- Detail rail nodes sit centered in equal columns with span lines; bigger dots/labels (fixes left bias).

### 2026-11-13 — Order detail top cards: compact equal row
- Harder compact pass: smaller progress nodes, denser heads, horizontal action rows (icon|copy|go).
- Both top cards stretch to the same short height; progress centered in the track card.

### 2026-11-13 — Order detail top cards: sleeker height
- Tracking + Staff Actions tighter heads/padding; progress rail vertically centered; compact action rows.

### 2026-11-13 — Order detail: Staff Actions height + mockup colors
- Tracking + Staff Actions share a stretched top row (equal height).
- Confirm Payment yellow/ready; Release to Depot locked gray with lock icon.

### 2026-11-13 — Order detail hero: shared plate, no hero CTAs
- Detail (+ list) use canonical `so-hero` crop/height; removed Back to Orders / Download PFI from hero.

### 2026-11-13 — Orders table viewport: 6 rows
- Table scroll area height shows six order rows (was four).

### 2026-11-13 — Tracker: drop Loading step system-wide
- Shared `DEALER_TRACKER_STEPS` is now 6 steps; RELEASED/LOADING/LOADED stay on Released to Depot until transit.
- Dealer dashboard/order headlines updated; staff + dealer rails inherit via `dealerTrackerSteps`.

### 2026-11-13 — Orders status tabs: drop PFI Issued & Exceptions
- Filter strip tabs are All / Awaiting / Checking / At Depot / In Transit / Completed only.

### 2026-11-13 — Orders tracking preview: meta type dialed back
- Preview detail lines slightly smaller (~0.95rem) with matching icon tiles.

### 2026-11-13 — Orders tracking preview: larger meta + View PFI blue
- Order detail lines ~1.5× type; premium icon tiles; meta grows to fill vertical space.
- View PFI: blue border/text; hover blue fill + white text.

### 2026-11-13 — Orders tracking preview: dealer-style rail + matched height
- Right Order Tracking card stretches with left workspace; more vertical padding; actions sit at bottom.
- Progress rail matches dealer dashboard (blue done / gold active / Done·Pending notes).
- Shared `trackerStepSecondary`; staff list + detail use same stage labels as dealer tracker.

### 2026-11-13 — Orders product badges side-by-side
- PMS/AGO pills stay on one row (no wrap) and are slightly smaller.

### 2026-11-13 — Orders table: padding, arrow-only actions, 4-row viewport
- Padded table shell; fixed height for 4 rows with internal scroll (empty space when fewer).
- Actions: eye removed; circular arrow only. Sticky thead inside scroll area.

### 2026-11-13 — Orders period dropdown above table
- Workspace card / filters no longer clip the period menu; raised stacking so it paints over the table header.

### 2026-11-13 — Orders filter widths/spacing
- Clearer gap after Reporting Period; slightly narrower Dealer + Search so period gets more room.

### 2026-11-13 — Orders reporting period: single-field custom range
- Period control: All time default, dark preset menu, Custom range shows `dd MMM yyyy – dd MMM yyyy` in the same field (no From/To inputs).
- Custom calendar: first click start (green), second click end (red); hidden `period`/`from`/`to` for Apply.
- File: `staff-orders-period-filter.tsx` + `staff-orders.css`.

### 2026-11-13 — Orders filters: drop Station, mockup spacing
- Toolbar is Reporting Period + Dealer + Search + Apply/Clear only; Station control removed.
- Wider gaps, calendar-prefixed period select, unlabeled search field (aria label kept).

### 2026-11-13 — Orders status tabs slightly taller/larger type
- Status filter pills: a bit more height and font size.

### 2026-11-13 — Orders KPI icons/text larger
- Bumped KPI icon tile, glyph, label, and value sizes for readability.

### 2026-11-13 — Orders KPI cards taller (~1.75×)
- Increased KPI card min-height/padding and icon size after icon-left layout.

### 2026-11-13 — Orders KPI cards: icon-left compact layout
- Stat cards: icon left, label + number stacked on the right (mockup), shorter vertical height.

### 2026-11-13 — Staff Orders page visual correction (Attachment 3)
- 7 KPI cards (Total, Awaiting Payment, Checking Payment, PFI Issued inclusive, At Depot, In Transit, Completed); removed EPRA banner from Orders list (home EPRA card retained).
- Compact status tabs + single-row filter toolbar; denser table; premium pager; tracking panel heading/status row + 3-button actions (View Order / View PFI / Track Delivery).
- Hero crop nudge via `.so-hero--orders`; completed tracker steps green; `stage=pfi-issued` filters orders with proforma.
- Files: `orders/page.tsx`, `staff-orders.css`, `stages.ts`, `staff-views.ts`, order detail `#tracking` anchor.

### 2026-11-13 — Fix NextAuth CLIENT_FETCH_ERROR locally
- Killed stale multi-port Next.js listeners; AuthProvider pins relative `basePath="/api/auth"` so session fetch stays same-origin.

### 2026-11-12 — Invite/role header icons match text height + fluid Users
- Invite Dealer / Invite Staff / role detail icons stretch to heading+caption height (1:1 tile).
- Users invites/roles spacing and type consume `--tri-*` tokens; tighter form columns on ≤1366px laptops.

### 2026-11-12 — Invite cards: tiny vertical spacing
- Invite Dealer / Invite Staff: slightly more form gap and head/inner padding for clearer vertical rhythm.

### 2026-11-12 — Module-based Roles & Permissions (5 app modules)
- Roles UI: Select Module cards (Dealer / Retail / Depot / Note Taker / Presentations), Module Access switch, contextual Navigation Tab matrix (Attachment 2).
- Extended `PermissionModule` with `access*` gates + dealer/depot/note/pres tab keys; `canUser` requires parent module access; middleware + note-taker/presentations/depot gates.
- Persistence still flat PermissionKey lists on `StaffRoleTemplate` / `SystemSetting` / user overrides; `migratePermissionKeys` infers `accessRetail` from legacy tab grants.
- New: `src/lib/permissions/app-modules.ts`, `role-permissions-panel.tsx`.

### 2026-11-12 — Permissions table denser + mockup line icons
- Reduced row/header vertical padding; removed vertical column rules; light zebra rows.
- Module column icons: thin-stroke slate line icons (no filled blue tiles), aligned like Roles & Permissions mockup.

### 2026-11-12 — Roles permissions: equal columns + admin-editable system matrices
- Permissions table: equal ⅓ columns, premium wrap, header icons (info/eye/pencil), row icons for real Staff/Dealer header tabs (Orders, Analytics, Messages, Support, Users, Settings, Stock Sale Reporting + Admin/Activity).
- Admins with Users write can edit system-role checkboxes; saves persist to `SystemSetting` (`staff.roleDefaults.*`) and apply Allow/Deny overrides to all INTERNAL users on that role so nav/`canUser` enforce immediately after session refresh.
- Custom role templates unchanged; Admin system role cannot drop Admin/Users write.
- Files: `system-role-defaults.ts`, `staff-role-templates.ts`, `permissions.ts`, `api/retail/roles/[id]`, `retail-users-client.tsx`, `retail-users.css`.

### 2026-11-12 — Active Users tab accent: thin top blue bar
- Selected management tab: yellow bottom dash replaced with a thin full-width blue highlight along the top of the blue pill.

### 2026-11-12 — Station dropdown portal + wider panel
- Station menu portals to `document.body` (fixed, z-index 9999) so it is never clipped by Invite Dealer card/`overflow`.
- Wider panel (~1.65× trigger, min 320px); search row forced single-line icon + placeholder with padding.

### 2026-11-12 — Station dropdown match Premium mockup
- Restyled Invite Dealer station multi-select to Premium Invite Dealer Station Selector: tinted search field, light-blue selected rows, square navy checkboxes, circular blue pin badges, white footer with blue count + Clear all.

### 2026-11-12 — Users tabs bare + station label one line
- Removed yellow top accent from Active/Pending/Roles tabs bar.
- Station selector placeholder shortened to “Select station...” and forced single-line ellipsis (no wrap).

### 2026-11-12 — Invite cards fit + bare (no top accent)
- Invite Dealer / Invite Staff: removed colored top highlight (plain white cards).
- Staff row overflow fix: equal `minmax(0,1fr)` columns + `min-width:0` on fields so Last Name stays inside the card.

### 2026-11-12 — Invite cards: blue accent + tinted inputs
- Invite Dealer / Invite Staff: top highlight is Trinity blue (`#3551A5`), not yellow.
- Input controls: fixed ~2.05rem height, light blue fill `rgba(53,81,165,0.06)`, matching mockup sleek row.

### 2026-11-12 — Users page mockup polish (yellow accents + denser cards)
- Removed Invite Dealer corner forecourt image (card is all white).
- Yellow top accent on invite cards, tabs bar, content panels, roles side/main.
- Tighter vertical spacing: shorter inputs/buttons, denser invite/roles/table padding; tabs in a white bar; square perm checkboxes like mockup.

### 2026-11-12 — Staff Portal hero unified to Messages plate
- Extracted Messages `.so-hero` into shared `staff-portal-hero.css` (asset `trinitynrg-forecourt-at-sunset.png?v=5`, `background-size:cover`, `background-position:42% 30%`, `min-height:220px`, same padding/gradient).
- Home / Stock Sale Reporting / Users / Orders / Support / Messages all use that exact plate (no per-page `<img>` 128% crop). Markup aligned to Messages eyebrow/title/sub pattern.
- Fix: CSS `@import` of the shared hero failed under Turbopack (Home showed navy block + dark text). Import `staff-portal-hero.css` from `staff-portal-shell.tsx` instead so every Staff Portal page loads the plate.

### 2026-11-12 — Fix Users route conflict (home vs workspace)
- Removed `(workspace)/users` — Next.js cannot have parallel `users` pages under `(home)` and `(workspace)` for the same path. Users lives only under Staff Portal `(home)/users`; header Users nav already points there.

### 2026-11-12 — Staff Portal Users Management redesign
- Moved `/intelligence/retail/users` under Staff Portal `(home)` shell (hero + horizontal nav).
- Premium light UI: sunset forecourt hero, Invite Dealer / Invite Staff cards overlapping hero, three tabs (Active Users, Pending Invitations, Roles & Permissions).
- Invite Dealer: searchable multi-station selector (Upload 4), org identification panel (Upload 5), existing invite API + External ID rules.
- Invite Staff: department + role dropdown; custom role templates apply as permission allow-ticks on invite.
- Roles: system roles (Admin / Executive / Staff Member) + `StaffRoleTemplate` CRUD; Create Role modal (Upload 6); permission matrix READ/WRITE; duplicate/edit/delete for custom templates.
- New: `prisma` model + migration `20261112120000_staff_role_templates`, `src/lib/users/staff-role-templates.ts`, `/api/retail/roles`, `create-role-modal.tsx`; rewritten `retail-users-client.tsx` / `retail-users.css` / `station-multi-select.tsx`.
- Staff Portal nav: Users link when `retailUsers.view`.

### 2026-11-11 — Monetary export + site fluid scale
- Monetary Sales: single **Export Report** dropdown (CSV / Excel / PDF), same pattern as reconciliation.
- Site-wide fluid root (`--tri-root-font`) + wider `--tri-content-max`; dealer hero grows with content (no CTA clip); staff wraps use content-max token.

### 2026-11-11 — Monetary Sales controls + payment legend
- Period/date toolbar: segmented control + pill date field (mockup layout).
- Collections payment rows: bordered pills filling the card; Cash/M-Pesa/Card colors match mockup (blue / yellow / light blue).

### 2026-11-11 — Stock Intelligence mid-row polish
- Sales Performance: horizontal PMS/AGO pills with volume + bar beside (not stacked).
- Layout: Tank Levels + Sales Performance side-by-side; Targets & Projections full-width below (no table scroll).
- Tank Levels: cylinder cap/base, product badges, gloss + meniscus fill styling.

### 2026-11-11 — SSR reconciliation layout polish
- Stations sidebar capped to right-pane height (`height:0; min-height:100%`) with internal scroll; station name + dealer badge; Trinity yellow dots.
- Sync official catalog stations into DB when short (`ensureOfficialStationsInDb`) so all ~22 stations list.
- Section selectors: always yellow top accent (selected + idle); blue fill when active; no yellow bottom underline.
- Caption on its own full-width row (single line); **Export Report** dropdown.

### 2026-11-11 — SSR section selector cards
- Stock Sale section cards restyled like Staff Home KPI cards (top accent borders, softer shadow); removed yellow underline on selected state; kept blue fill when active.

### 2026-11-12 — Dealer heroes use staff-identical <img> crop
- Background-image crop could not match staff. Dealer portal heroes now render `<DealerHeroMedia />` — same asset and exact CSS as staff `.sh-hero__img` / `.ssr-hero__img` (`width:128%`, `height:100%`, `object-fit:cover`, `object-position:18% 30%`).
- Wired on dashboard, orders, order tracking, place order, stock reporting/wizard/submitted, messaging, support. Access/login/forgot-password unchanged.
- Fix: force `max-width:none` + `height:100% !important` so Tailwind/preflight `img { max-width:100%; height:auto }` cannot collapse the plate to a top-sky-only crop (canopy was falling below the hero).

### 2026-11-11 — Staff hero revert to prior forecourt plate
- Reverted staff Home/SSR heroes to `trinitynrg-forecourt-at-sunset.png?v=6` with prior `128%` left-pin / `object-position: 18% 30%`. Messaging/Analytics/Dealers back to `dashboard-hero-station.jpg` prior crop.

### 2026-11-11 — Targets modal drop cover-alert UI
- Removed non-mockup **Cover alert days** (Warn/Crit) editors from the targets modal; Alert Level stays badge-only. Defaults (warn 3 / crit 1) still drive classification server-side.

### 2026-11-11 — Targets modal compact + bidirectional cascade
- Scaled Set Sales Targets modal to fit one laptop view; station + Target Period styled to mockup; holdings alert column is badge-only so no horizontal scroll.
- All Daily/Weekly/Monthly/Yearly fields editable; any edit cascades via daily rate (÷7/÷30/÷365). Live comparisons use actual calendar days in the selected month/year (`comparisonPeriodTarget`).
- Files: `staff-stock-intelligence.tsx/.ts`, tests, stock-reporting page (intel + monetary), `staff-stock-reporting.css`.

### 2026-11-11 — SSR recon controls single row
- Stock Reconciliation period chips + date + 3 KPI cards stay on one line (mockup): `.ssr-controls` `nowrap`, chips `nowrap`, KPIs `margin-left: auto` and shrink; wrap only below 800px.

### 2026-11-11 — SSR hero canopy further right
- Wide laptop heroes are width-locked under `object-fit: cover`, so `object-position` X alone had no visible pan. Hero img now `width: 128%` pinned `left: 0` (SSR + Staff Home) so the right of the plate is cropped and the canopy sits further right; cache `?v=6`.

### 2026-11-11 — SSR hero canopy crop
- Stock Sale Reporting hero `object-position` nudged left (42% → 28%) so the station canopy sits further right in frame.
- Hero copy vertically centered and nudged right for professional placement (SSR + Staff Home).

### 2026-11-11 — Staff targets modal redesign (Stock Intelligence)
- Redesigned **Set Sales Targets & Stock Thresholds** modal to match approved mockup: header copy, section focus tabs (both panels stay visible), station selector, target-period emphasis, PMS/AGO badges, auto-calc + how-it-works info boxes, footer actions.
- Preserved existing `StationStockIntelligenceConfig` GET/PUT, ×7/×30/×365 derivation (null = derived), two-day holding derivation, computed alert preview + warn/crit cover days, unsaved-change confirm, station switch load/save.
- Files: `staff-stock-intelligence.tsx`, `staff-stock-reconciliation.tsx` (stations wiring), `staff-stock-reporting.css`.

### 2026-11-11 — Staff SSR station labels + Home container polish
- Stock Sale Reporting sidebar lists **Dealer — Station** for every mapped station (sorted by dealer), scrollable list panel.
- Staff Home containers: light dealer-style top accent borders on KPI / ops / intel cards (Trinity blue/yellow accents).
- Prisma singleton freshness: require `stationStockIntelligenceConfig` delegate (fixes Turbopack stale client `findFirst` crash).

### 2026-11-11 — Staff Monetary Sales (Stock Sale Reporting §3)
- Implemented Monetary Sales section on shared SSR shell: 7 KPIs, revenue breakdown (snapshotted shift prices / weighted avg), collections donut (Cash/M-Pesa/Card), targets vs actual (volume targets × price), SVG revenue trend (missing days not zeroed).
- Aggregation in `staff-monetary-sales.ts` from CLOSED `StockSaleReport` monetary fields; monetary variance = collections − expected revenue (separate from target variance). Export supports `section=monetary` (CSV/XLS/PDF). View Shift Reports reuses shifts page.
- Files: `staff-monetary-sales.tsx`, helpers/tests, page loader, export route, CSS.

### 2026-11-11 — Staff Stock Intelligence (Stock Sale Reporting §2)
- Implemented Stock Intelligence section (shared hero/section cards/station sidebar): 6 KPIs, tank level viz from `StationTank`, sales performance bars, targets & projections, stock holding/replenishment, forecast outlook.
- New effective-dated `StationStockIntelligenceConfig` (+ migration); Set Targets & Thresholds modal (config-only) via PUT `/api/intelligence/stock-reporting/targets` (activity-logged). Contact Dealer → messaging deep-link `?c=`.
- Calcs in `staff-stock-intelligence.ts` (cover = stock÷avg CLOSED sales; station cover = min product; projections from avg×remaining days). Missing targets show “Not configured”; orders in transit noted but not counted as stock.
- Files: `staff-stock-intelligence.tsx`, intelligence helpers/tests, targets + contact-dealer APIs, schema/migration, messaging `?c=` open, CSS + page loader.

### 2026-11-11 — Staff Stock Reconciliation (Stock Sale Reporting §1)
- Replaced thin missing/closed lists with mockup Stock Sale Intelligence page: hero (same forecourt plate), 3 section cards, station sidebar + search, period controls, KPIs, recon table, insights, report details.
- Live aggregation from CLOSED `StockSaleReport` + tank/pump readings (`staff-reconciliation.ts`). Received/Purchases = 0 until delivery ledger exists. Completeness = CLOSED days vs expected Nairobi days (future days clipped).
- View Shift Reports list + variance explanations; export CSV / SpreadsheetML `.xls` / PDF via `/api/intelligence/stock-reporting/export` (activity-logged). Stock Intelligence / Monetary Sales cards navigate to placeholders only.
- Files: `(home)/stock-reporting/page.tsx`, `shifts/page.tsx`, `staff-stock-reconciliation.tsx`, `staff-stock-reporting.css`, `staff-reconciliation.ts` (+test), export route.

### 2026-11-11 — Staff Home hero/KPI layout polish
- Hero crop: `object-position: 42% 30%` + `--tri-hero-height-capped` so the blue Trinity canopy/fascia reads (not underside-only); nudged left vs prior right-heavy crop.
- KPI cards: horizontal icon | label/value/meta row (sleeker, shorter); tighter ops/intel panel padding and row gaps toward mockup density.
- Files: `staff-home.css`, `staff-home-dashboard.tsx` (KPI markup).

### 2026-11-11 — Staff Portal Home Dashboard redesign
- Replaced dark Retail Interface sidebar home with light Staff Portal shell (`StaffPortalShell`) + cinematic home (`StaffHomeDashboard`).
- `/intelligence/retail` now serves operational home (KPIs, Needs Action, activity, sales/losses, EPRA countdown) from live Neon data.
- Moved prior analytics dashboard to `/intelligence/retail/analytics`.
- Nav trimmed to Home / Orders / Analytics / Messages / Support / Settings / Stock Sale Reporting; header forced to a single non-wrapping row (fixes double-bar wrap).
- Needs Action only lists real outstanding counts; EPRA task only within 7 days of the next 15th.
- Added staff Support + Stock Sale Reporting list pages under `(home)` (live Prisma data).

### 2026-11-11 — Staff forgot-password split-screen redesign
- Rebuilt `/intelligence/forgot-password` on the shared `.dl` portal-auth shell (forecourt plate + right card) to match the Staff Password Reset mockup.
- Preserved reset API, portal-aware back-to-login (`?portal=`), and mailto support. Scoped `.dl--reset` card/CTA styles so login pages are unchanged.

### 2026-11-09 — Remove redundant PFIs header nav
- Dropped the top-level **PFIs** link from `DEALER_PRIMARY_NAV` (`src/lib/dealer/nav.ts`); it only opened `/dealer/orders?view=documents` and crowded Stock Sale Reporting.
- Orders page still has the **PFIs & Documents** sub-tab. Primary highlight for that view stays on **Orders**.

### 2026-11-09 — Trinity site-wide responsive token system
- Added `src/styles/responsive-tokens.css` (`--tri-font-*`, `--tri-space-*`, `--tri-page-gutter`, content max, short-height hero caps) imported from `globals.css` as `layer(base)` so Tailwind v4 keeps `:root` defs.
- Remapped Access, portal-auth, staff login leftovers, dealer portal shell + modules (dashboard, orders, place-order, tracking, SSR/wizard, messaging, support) to tokens; hero uses capped `--dp-hero-height`.
- Staff TRI retail shell/titles + short-height padding; depot continues via shared dealer login/portal CSS.
- Cursor rule `.cursor/rules/responsive-tokens.mdc`: new UI must consume `--tri-*` (no parallel hard-coded major type/spacing).
- Smoke: Access + dealer login — no shell overflow at 1280×720 / 1366×768 / 1440×900 / 1920×1080 / 390×844; short-height caps hero to 180px (≤800) / 150px (≤720).
- Scope: proportional scale/reflow only; dedicated mobile card UIs deferred.

### 2026-11-09 — RTT form field sizing polish
- Full-width reason textarea (no vertical resize); shared 42px input/select height; map panel aligned to control height.
- File: `dealer-stock-reporting.css`, `rtt-calibration-page.tsx`.

### 2026-11-09 — RTT Record New form redesign (mockup + job card)
- Redesigned Record New RTT: pump select, auto product/tank info panel, volume, required reason (250 chars), optional PDF job card (drag/drop, 10 MB).
- Server timestamp only; pump→tank via `linkedTankForPump` (PMS-1→PMS Tank 1); block saves when day CLOSED; optional PDF stored under `.data/rtt-job-cards`.
- Today's RTT by Pump columns + Activity Log (reason, job card download). Migration `20261109193000_station_pump_rtt_job_card`.
- Files: `rtt-calibration-page.tsx`, `dealer-stock-reporting.css`, `rtt.ts`, `rtt-storage.ts`, `rtt-constants.ts`, `actions.ts`, job-card API route, schema/migration, `rtt-mapping.test.ts`.

### 2026-11-09 — Fix stale Prisma findMany crash (Turbopack)
- Hardened `prisma.ts` to recreate the client when any SSR/support delegate is missing (`stockSaleReport`, RTT, tickets, etc.). Regenerated client; killed stale Node on :3000.
- File: `src/lib/prisma.ts`.

### 2026-11-09 — Staff + depot login match dealer shell/forecourt
- Trinity Staff and Depot logins now use the same left forecourt plate (`trinitynrg-forecourt-at-sunset.png`, cover/center) and dealer login card UI via shared `portal-auth.css` + `PortalLogin` / `BrandPanel`.
- Files: `portal-login.tsx`, `portal-auth.css`, `intelligence/login/page.tsx`, `depot/login/page.tsx`, `dealer/login/page.tsx`, `activate-password-form.tsx`.

### 2026-11-09 — Access headline: two lines like dealer login
- Caption breaks as “One connected platform” / “for Trinity Energy.” (explicit `<br />`, wider max-width).
- Files: `access/page.tsx`, `access.css`.

### 2026-11-09 — Access forecourt: remove navy letterbox, full-bleed again
- The blue frame was the panel `#071833` showing through `scale(0.86)`. Reverted access to full-bleed `background-size: cover` (same as dealer login). Zoom-out-via-scale is not viable without letterboxing.
- Files: `access/page.tsx`, `access.css`, `dealer-login.css`.

### 2026-11-09 — RTT page: equal-height top cards
- Stretch Record New RTT to match Today's RTT by Pump; pin Save/Clear to the card foot.
- Files: `rtt-calibration-page.tsx`, `dealer-stock-reporting.css`.

### 2026-11-09 — Report Records: single Reporting Date filter
- Replaced date-range (`from`/`to`) with one `date` query param — filter/export for that reporting day only.
- Files: `report-records-page.tsx`, `records/page.tsx`, `api/stock-reporting/records/export/route.ts`, `dealer-stock-reporting.css`.
- Legacy `from`/`to` still accepted as fallback when `date` is absent.

### 2026-11-09 — Report Records filters/export match mockup

- Filter row: white fields on card (no grey tray), mockup date display `01 Oct 2026 – 09 Nov 2026` with dual overlay date pickers, Apply yellow shadow + Clear outline.
- Export: light-blue `#EEF4FF` button with download icon + chevron and green spreadsheet menu icons.

### 2026-11-09 — Report Records UI, filters, pagination, CSV/Excel export

- Rebuilt `/dealer/stock-reporting/records` to match mockup: hero copy, card header + Export menu, date-range + status filters, Apply/Clear, table (date/pumps/tanks/sales/revenue/collections/status/actions), pagination.
- Drafts + closed listed together; Resume opens `nextIncompleteStage`; incomplete numeric cells show `—`.
- Export API `/api/stock-reporting/records/export` (CSV + SpreadsheetML `.xls`) respects filters/station auth; formula-injection sanitized.
- `listReportRecords` now returns `{ rows, total }` with date range + skip/take; no schema migration (existing DRAFT/CLOSED boundary preserved — close only via Close Shift).

### 2026-11-09 — SSR dashboard: reuse Dealer Dashboard order progress CSS

- Today’s Stock Report stage rail now uses the same `.dd__progress*` markup + `dealer-dashboard.css` (with `!important`) as the dashboard order tracker — fixes unstyled/plain-text rail from SSR-only classes not applying.

### 2026-11-09 — Pump meters: numeric-only fields, 4 significant figures

- Opening/closing meter inputs strip non-numeric characters while typing and round to 4 significant figures on blur (`sanitizeNumericLitresDraft` / `commitLitresField`).

### 2026-11-09 — Pump meters: force first-time banner styles + drop How it works

- Removed **How it works** from Pump Meter Readings.
- Banner + **Initial Setup** pills now use inline styles (plus CSS) so Turbopack CSS cache can’t leave them unstyled; restarted clean dev on `:3001`.

### 2026-11-09 — Pump meters: first-time setup banner + Initial Setup badges

- Banner matches mockup: `#EEF4FF` / `#C5D6FF`, 12px radius, 20×12–14 padding, 24px info icon, vertical divider, 16px bold heading + 13.5px muted description.
- Uninitialized opening inputs show a right-aligned yellow `#FFF0A8` **Initial Setup** pill; inherited openings stay read-only without the badge.

### 2026-11-09 — Pump meters: compact first-time meter setup banner

- Replaced large yellow opening-init copy with a compact premium banner above the readings table: heading **First-Time Meter Setup**, short description, light blue `#EEF4FF` / border `#D3E1FA`, icon chip. Still only when any pump needs initialization.

### 2026-11-09 — Pump meters: move opening-init copy above table

- Removed per-row “Initial opening…” hints and “View RTT Records” links under table cells.
- When pumps need first-time opening entry, show one notice above the table explaining first-report editability and that openings will carry forward from prior closings afterward.

### 2026-11-09 — Fix stale Prisma client missing StationPumpRttEvent

- Dev crash `Cannot read properties of undefined (reading 'groupBy')` on pump-meters / RTT: Turbopack kept a pre-migration Prisma singleton without `stationPumpRttEvent`.
- `prisma.ts` now recreates the client when that delegate is missing; RTT totals aggregate via `findMany` instead of `groupBy`. Restarted `npm run dev` after `prisma generate`.

### 2026-11-09 — RTT & Truck Calibration + Report Records + opening meters

- New module `/dealer/stock-reporting/rtt` matching approved mockup: summary cards, RTT Recording / Truck Calibration tabs (truck = empty state), Record New RTT form, Today’s RTT by Pump, Activity Log with view/correct.
- Sidebar: **Stock Reporting**, **Report Records**, **RTT & Truck Calibration** (history + downloads consolidated; old routes redirect).
- Schema: `StationPump.meterInitialized` + `StationPumpRttEvent` (migration `20261109190000_station_pump_rtt_events`) — multiple RTT events per pump/day with idempotent `submissionKey` and correction audit.
- Pump meters: opening editable only for uninitialized pumps; RTT Applied read-only from live events; net sales auto-recalculate; RTT recorded before/during draft syncs into open reports.
- Files: `rtt.ts`, `rtt-calibration-page.tsx`, `records/page.tsx`, pump/form/constants/actions updates, `rtt-calc.test.ts`.

### 2026-11-09 — Remove decorative blue/yellow waves system-wide

- Removed layered blue/yellow wave SVGs from Stock Sale Reporting (nav + cards + wizard), Support Centre, and dealer Messaging empty thread. Deleted `stock-reporting-waves.tsx` and related CSS.

### 2026-11-09 — Dealer hero: new forecourt plate (exact as provided)

- Replaced shared portal hero with `forecourt-hero-banner-v4.jpg` (native **1024×211**, as attached). Still shown full-bleed at native aspect (`100% 100%`, height `calc(100vw * 211 / 1024)`), no cover crop. Used via `dealerHeroPhotoStyle` on every dealer portal page hero.

### 2026-11-09 — Fix ensureStationPumps/Tanks unique constraint crash

- `ensureStationPumps` / `ensureStationTanks` only looked for `active: true`, then `createMany` collided with inactive (or concurrent) rows on `(stationId, pumpKey|tankKey)`. Now upserts missing keys and reactivates inactive defaults.

### 2026-11-09 — Dealer hero: show full forecourt plate (no cover zoom)

- Dropped `background-size: cover` / `72% 42%` crop. Hero now uses the full `forecourt-hero-banner-v3.jpg` (5120×745) at `100% 100%` with height `calc(100vw * 745 / 5120)` so the plate is not scaled in or out of its native aspect.

### 2026-11-09 — Stock Sale Reporting: Submitted confirmation page

- Post-close confirmation at `/dealer/stock-reporting/report/[id]/submitted` matching the approved success mockup (sidebar completed stages, success banner, stock/monetary cards, actions).
- Persists stable `reportReference` (`SSR-{CODE}-{YYYY-MM-DD}`) + equipment snapshot on close; PDF via `/api/stock-reporting/reports/[id]/pdf`; print stylesheet; New Daily Report blocked when today’s report is already closed.
- History shows reference + View/PDF; close redirects only after backend success.

### 2026-11-09 — Stock Sale Reporting Step 4: Monetary Reconciliation

- Full wizard UI for `/dealer/stock-reporting/monetary`: expected sales table, expected vs collections, Cash/M-Pesa/Visa inputs, status banners, confirm modal, close shift.
- Schema: monetary fields + `MonetaryState` + `StockSaleMonetaryAudit` (migration `20261109170000_stock_sale_monetary`).
- Expected sales = meter volume × snapshotted EPRA max pump prices (temporary; flags missing prices / no intra-day allocation). Exact balance required to close; discrepancy notes saved but do not unlock closure.
- Files: `monetary-form.tsx`, `lib/stock-reporting/monetary.ts`, `monetary-calc.ts`, report detail success state.

### 2026-11-09 — Stock Sale Reporting Step 3: Wet Stock Reconciliation

- Full wizard UI for `/dealer/stock-reporting/wet-stock`: meter vs tank vs variance cards, resolution radio options (delivery / review / loss), draft/continue/save&exit.
- Schema: wet fields on `StockSaleReport` + `StockSaleWetAudit` (migration `20261109160000_wet_stock_reconciliation`). Variance = Meter − Tank (signed). No fabricated deliveries. Loss = pending review acknowledgment. Source edits invalidate wet decisions.
- Monetary page gated until Step 3 complete.
- Applied migration `20261109160000_wet_stock_reconciliation` to Neon; fixed `WetStockState` typing in `wet.ts` (draft/complete state assignment).

### 2026-11-09 — Stock Sale Reporting Step 2: Tank Dip Readings

- Full wizard UI for `/dealer/stock-reporting/tank-dips` matching Tank Dip mockup (table, ullage/sales, summary cards, back/draft/continue).
- Schema: `StationTank`, `StockSaleTankReading` (migration `20261109150000_stock_sale_tank_readings`). Sales = Opening − Closing; Ullage = Capacity − Closing; provisional when closing &gt; opening. Completing advances to wet-stock stub with meter/tank totals retained.
- Files: `tank-dips-form.tsx`, `lib/stock-reporting/tanks.ts`, `tank-calc.ts`, wet-stock page gate.

### 2026-11-09 — Stock Sale Reporting Step 1: Pump Meter Readings

- Full wizard UI for `/dealer/stock-reporting/pump-meters` matching Daily Fuel Stock Report mockup (sidebar stages, summary cards, readings table, totals, draft/continue/save&exit).
- Schema: `StationPump`, `StockSalePumpReading` (migration `20261109140000_stock_sale_pump_readings`). Sales = Closing − Opening − RTT; openings from last closing; complete stage advances to tank-dips stub.
- Files: `dealer-stock-wizard.css`, `pump-meters-form.tsx`, `stock-reporting-wizard-shell.tsx`, `lib/stock-reporting/pumps.ts`, `pump-calc.ts`.

### 2026-11-09 — Default station tanks: 2 PMS + 2 AGO

- Temporary equipment default for every station: 4 pumps, 4 tanks (2 PMS + 2 AGO). Persisted on `Station.pumpCount` / `tankCount`; summary card shows `4 Pumps · 2 PMS · 2 AGO`.

### 2026-11-09 — SSR station load: stale Prisma client

- “No station” / “Could not load station configuration” was `Unknown field pumpCount` from a Turbopack-cached Prisma client older than migration `20261109120000_stock_sale_reports`. Regenerated client + restarted `npm run dev`.

### 2026-11-09 — SSR heroes: Place an Order + Pay PFI

- Stock Sale Reporting dashboard + module shell heroes now include shared `DealerHeroActions` (same as Orders / Messages / Support).

### 2026-11-09 — Header: drop Place an order, space nav

- Removed yellow **Place an order** from `DealerShell` desktop header (kept in mobile secondary menu).
- Gave primary nav more room and even spacing so **Stock Sale Reporting** no longer collides with search.

### 2026-11-09 — Hero vs access/login image split

- Portal heroes (all dealer pages via `hero.ts`): new ultrawide panoramic `forecourt-hero-banner-v3.jpg?v=63` (from uploaded 1.5× plate; upscaled 5120×745). Framing `cover` / `72% 42%`.
- Access gateway + dealer login left panels: `trinitynrg-forecourt-at-sunset.png` (mockup `Trinitynrg Forecourt at Sunset.png`) — deliberately **not** the hero plate.
- CSS: `access.css`, `dealer-login.css`, portal hero CSS vars.

### 2026-11-09 — Stock Sale Reporting main dashboard

- New dealer module `/dealer/stock-reporting` matching approved Stock Sale Reporting mockup (hero, module nav + waves, summary cards, today’s progress tracker, Reporting Process guide, Recent Reports table).
- Primary nav: **Stock Sale Reporting**; header **Place an order** CTA added to match mockup.
- Persistence: Prisma `StockSaleReport` (+ `Station.pumpCount` / `tankCount`) migration `20261109120000_stock_sale_reports`. Start/Continue/Start Over (draft reset with confirm) via server actions; stage wizard screens are stubs pending follow-up.
- Sub-routes: history, downloads (boundary stub), report detail (org-scoped), pump-meters / tank-dips / wet-stock / monetary stubs.
- Files: `src/app/dealer/dealer-stock-reporting.css`, `src/components/dealer/stock-reporting-*.tsx`, `src/lib/stock-reporting/*`, nav + shell updates.
- **DB note:** `npx prisma migrate deploy` applied `20261109120000_stock_sale_reports` against the database configured in local `.env` (Neon `ep-quiet-wildflower-zaag2pmh`) during implementation. Confirm staging parity separately if staging uses a different URL.

### 2026-11-09 — Hero: closer canopy zoom (not farther)

- Stopped “farther back” framing. Hero photo now `background-size: 155%` with position `78% 34%` so the station canopy reads closer/larger on the right. CSS vars `--dp-hero-photo-size` / `--dp-hero-photo-position` wired through portal + page hero rules. Cache `?v=62`.

### 2026-11-07 — Hero: swap panoramic plate (Twilight forecourt)

- Swapped hero to user `Twilight_at_Trinitynrg_Fuel_Station` (native still 1024×341; exported 5120×1707 for cover). Same framing (canopy right). Cache `?v=61`.

### 2026-11-07 — Hero: continuous panoramic forecourt plate

- Replaced spliced banner with user-provided continuous panoramic `Trinitynrg Sunset Forecourt` (~1024×341 → 3× 3072×1023 JPG). Canopy already parked right with open left sky/pavement; CSS `cover` spans full hero width (no sky duplicate). Position `center 28%` for sky+canopy. Cache `?v=60`.

### 2026-11-07 — Hero: ultrawide master (7680×1120) + mockup framing

- Cursor `GenerateImage` unavailable; photo-sourced ultrawide splice attempts (`?v=58`–`v=59`) superseded by continuous panoramic plate above.

### 2026-11-07 — Hero: sky full-bleed + canopy farther (mockup framing)

- Yes, possible: CSS `cover` alone cannot zoom the canopy out on ultrawide viewports, so the banner is precomposed. Earlier `?v=57` plate superseded by ultrawide master above.

### 2026-11-07 — Hero: sky full-bleed + canopy farther right (earlier)

- Precomposed sky + station crop iterations (`?v=41`–`v=56`); superseded by mockup-matched plate above.

### 2026-11-07 — Hero restore: cover + right bias

- Removed transform/img scale layer (black void on right, missing hero copy). Back to simple `background-image` + `cover` on original `forecourt-sunset.jpg`, position `78% 32%` so canopy sits on the right. Veils still off. Cache `?v=39`.

### 2026-11-07 — Hero farther without stretch (img + object-fit)

- Careful zoom-out: `<DealerHeroPhoto />` uses the original `forecourt-sunset.jpg` in a real `<img>` with `object-fit: cover` + `scale(0.70)` / origin `60% 28%` — canopy farther/center-right, aspect preserved (no ultrawide bake). Veils still off. Cache `?v=38`. Superseded — scale left black gap + missing copy.

### 2026-11-07 — Hero unstretch: original photo + cover

- The “farther” ultrawide bake stretched the whole photo. Reverted to unmodified `forecourt-sunset.jpg` with `background-size: cover` (aspect preserved) and `62% 30%`. Veils still off. Cache `?v=37`.

### 2026-11-07 — Hero farther plate (simple background again)

- Dropped the broken scale/photo-layer experiments (solid orange). Baked crisp continuous `forecourt-sunset-hero.jpg` from the high-res PNG with a wider vertical FOV so the canopy reads farther; normal `background-image` + cover. Veils still off. Cache `?v=36`. Superseded — that bake stretched the image.

### 2026-11-07 — Hero farther + crisp (DOM photo layer)

- Added `<DealerHeroPhoto />`: high-res `forecourt-sunset.png` on a real layer (`scale 0.56`, origin `60% 26%`) so the canopy reads farther/center-right without composites or washes. Veils still off. Cache `?v=35`. Superseded — layer failed to paint (solid orange).

### 2026-11-07 — Hero photo restore (fix broken ::before scale)

- Reverted the `::before` transform scale layer (photo vanished → solid navy). Restored raw `forecourt-sunset.jpg` as the hero `background-image` with `cover` + `62% 28%` (center-right). Veils still off. Cache `?v=34`.

### 2026-11-07 — Hero canopy farther via CSS scale (raw photo)

- Kept unmodified `forecourt-sunset.jpg`. Framed canopy farther / center-right with a shared `::before` photo layer (`scale 0.52`, origin `60% 24%`) — no composites, no veils. Tokens in `hero.ts` (`?v=33`). Superseded — photo layer failed to paint.

### 2026-11-07 — Hero reset to raw sunset photo (no washes)

- Pointed all dealer heroes at unmodified `forecourt-sunset.jpg` (same bytes as `Trinitynrg Forecourt at Sunset.jpg`). Removed CSS hero veils/washes on dashboard, orders, place-order, messaging, support, order-tracking, and portal shell. Cache `?v=32`. Baseline before any further framing.

### 2026-11-07 — Hero canopy farther back (mockup scale)

- Rebaked single `forecourt-hero-banner-v2`: true upper-sky golden plate (no canopy in sky strip) + station object ~56% width on the right with sky above the blue fascia and open left for hero copy — farther than the full-bleed underside zoom. Cache `?v=31`.

### 2026-11-07 — Hero canopy high + open left sky (single plate)

- Removed two-layer CSS (station sank under the summary cards). Rebaked single `forecourt-hero-banner-v2` underside strip with canopy high (~20% from top), left canopy bleed cleared to golden sky for hero copy, continuous plate (no cool divide). Cache `?v=30`.

### 2026-11-07 — Hero canopy farther out (two-layer mockup framing)

- Ultrawide single-strip crops kept stretching the canopy full-bleed; switched to two-layer heroes: golden `forecourt-hero-sky.png` plate + natural-aspect `forecourt-hero-photo.png` sized farther out on the right (`auto ~205%` height, soft left mask). Shared CSS on all dealer heroes; tokens in `hero.ts` (`?v=26`). Superseded by single-plate `?v=30`.

### 2026-11-07 — Hero canopy farther out (mockup framing)

- Rebuilt `forecourt-hero-banner-v2` from `forecourt-sunset.png` as one continuous strip (no sky composite): more sky above the canopy so the station reads farther out like the Dashboard mockup; soft left-sky warmth only to keep the plate golden without bringing back the cool divide. Cache `?v=20`.

### 2026-11-07 — Hero canopy left/up + seam past MEMISI

- Rebaked `forecourt-hero-banner-v2` from the v18 plate: ~22% further left crop + ~15% bottom cut (canopy higher) and a soft left-sky warmth blend so the cool/golden divide sits left of hero copy (second M in MEMISI). Softened left hero veils. Cache `?v=19`.

### 2026-11-07 — Hero left-sky seam soft color grade

- Restored original banner, then baked a ~14% left crop into `forecourt-hero-banner-v2` so canopy sits further left and cool-sky seam moves off the hero-copy zone (CSS `background-position` cannot pan on wide viewports with cover). Softened left hero veil. Cache `?v=18`.

### 2026-11-07 — Support nav yellow + brand yellow normalization

- Support Centre left-nav active state: solid Trinity yellow `#ffcc00` only — removed the inset left streak (`box-shadow: inset 3px 0 0`).
- Replaced darker brand yellows (`#f5b800`, `#ffb800`, `#ffc107`, `#f0a500`, `#ffd633`, `#ffc933`, related rgba) with `#ffcc00` across dealer + shared UI tokens (`globals.css` included). Soft pale tint backgrounds left as washes.

### 2026-11-07 — Uniform dealer hero on Messages + Support

- Messages/Support heroes were shortened to 185px (and Messages further to 160px on narrow viewports), which cropped/squashed the shared forecourt banner vs Dashboard/Orders (`--dp-hero-height: 260px`).
- Locked `.dm__hero` / `.ds__hero` to `--dp-hero-height`, matched Orders veil + inner padding (`1.55rem` / `3.85rem`), removed Messages mobile height shrink.
- Files: `dealer-messaging.css`, `dealer-support.css`.

### 2026-11-07 — Support Centre Contact Trinity tab (Tab 4)

- Built Contact Trinity mockup: four reach methods (ticket / messages / tel / mailto), department grid preselecting Raise Ticket department, right-side contact info / hours / urgent call card, contact hero subtitle + waves.
- Contact config: `SUPPORT_EMAIL`, `PFI_COMPANY.phones`, `SUPPORT_LOCATION`, `SUPPORT_HOURS` in company contact module; Raise form accepts `initialDepartment` via state + `?department=`.
- Files: `support-centre.tsx`, `dealer-support.css`, `support/page.tsx`, `support-card.tsx`, `lib/company/contact.ts`.

### 2026-11-07 — Support Centre FAQ tab (Tab 3)

- Implemented Frequently Asked Questions to match approved mockup: searchable accordion, category pills, Still need help / Quick Links / speak cards, FAQ-active left nav (pale yellow + yellow bar), hero subtitle for FAQ.
- Structured FAQ data in `lib/support/faq-data.ts` (filter by category + keywords); unit tests in `faq-data.test.ts`.
- Files: `support-centre.tsx` (FaqPanel/FaqAside), `dealer-support.css`, `faq-data.ts`, `faq-data.test.ts`, `support/page.tsx` (section query).

### 2026-11-06 — Hero CTAs aligned like Dashboard

- Removed floating shell Pay bar. **Place an Order** + glowing **Pay for this PFI** sit under hero copy (left) on Orders / Order Tracking via `DealerHeroActions` + `PayPfiProvider`. Dashboard unchanged. Place Order page shows Pay CTA only when payable.

### 2026-11-07 — Raise a New Ticket mockup fidelity

- Rebuilt Raise Ticket tab to match approved form mockup: back link, yellow ticket header + waves, Your details identity cards, department/priority row, subject/description with 2,000 counter, related ref + dropzone, Cancel/Submit footer.
- Right column switches to Ticketing Guide + Priority Levels on Raise tab. Description max synced to 2,000 in constants/service.
- Files: `support-centre.tsx`, `dealer-support.css`, `lib/support/constants.ts`, `lib/support/service.ts`.

### 2026-11-07 — Dealer Support Centre + ticketing system

- Replaced Support popup with full `/dealer/support` page matching My Tickets mockup (hero, 3-column workspace, filters, table, status guide).
- Prisma models: `SupportTicket`, messages, attachments, events, sequence (`TRN-*`); migration `20261107100000_support_tickets`.
- Dealer APIs for create/list/detail/reply/download; staff foundation APIs under `/api/support/staff/*` + `support` permission module.
- Local private attachment storage under `.data/support-uploads` (MIME sniff + size limits). FAQ + Contact Trinity sections; ticket detail page with timeline + conversation.
- Header Support is a real nav link (yellow active). Files: `support/*`, `dealer-support.css`, `support-centre.tsx`, `support-ticket-detail.tsx`, `nav.ts`, `permissions.ts`, schema/migration.

### 2026-11-06 — Dealer Messaging premium two-state redesign

- Rebuilt `/dealer/messaging` to match approved empty + selected mockups: shared forecourt hero, light canvas, three floating white panels (~29/43/28).
- State A: empty chat illustration + CTA + waves; Contact Intelligence idle with Recent Orders / Shared Files cards.
- State B: selected row (yellow accent), active thread, composer, profile + Related Orders / Shared Files from real context API.
- Fixed `MessagingApp` dealer class (`msg-app--dealer`); staff dark UI unchanged. Preserved Pusher, send, directory, unread filters.
- Files: `messaging/page.tsx`, `dealer-messaging.css`, `messaging-app.tsx`, `messaging.css`.

### 2026-11-06 — Pay PFI modal smaller + above everything

- Modal portaled to `document.body` with `z-index: 10000` so KPI cards / tracker never stack above it.
- Dialog tightened (~640px, denser type/padding); overlay darker (`0.72`) + `blur(10px)` so the page softens behind payment.
- Files: `pay-pfi-panel.tsx`, `pay-pfi-panel.css`.

### 2026-11-06 — Global glowing Pay for this PFI

- When any order is payable, pulsating **Pay for this PFI** available via layout → context. Dashboard hero uses glowing button next to Place an Order. `lib/dealer/pay-pfi.ts` maps oldest payable order.

### 2026-11-06 — Dashboard tracker matches order-tracking steps

- Fixed dashboard active-order progress: horizontal rail with blue checks / yellow current / Pending notes (same as Order Tracking). Header uses truck icon + stage pill. Hardened `.dd .dd__progress*` CSS so styles always apply.

### 2026-11-06 — Pay PFI modal mockup fidelity

- Rebuilt Pay PFI modal to match approved mockup: yellow header rule, two-column amount + breakdown, method cards, bank panel with verified `PFI_BANK_ACCOUNTS`, read-only payment reference + copy, optional your-bank, footer trust + **Continue to bank payment** → confirm step → `paymentAction`.
- Card method shown but unavailable (no gateway). Pulse suppressed while modal open.

### 2026-11-06 — Pay PFI CTA/modal + crumbs + dashboard tracker

- Order tracking (payment stage): pulsating yellow **Pay for this PFI** above tracker; opens Pay PFI modal (existing `paymentAction`).
- Yellow breadcrumb trail on order detail + place/review order (`Orders › …`).
- Dashboard active-order progress restyled to match order-tracking stepper (blue checks, yellow current, connector rail).
- Files: `pay-pfi-panel.tsx|css`, `orders/[id]/page.tsx`, `order-tracking.css`, `place-order-form.tsx`, `dealer-place-order.css`, `dashboard/page.tsx`, `dealer-dashboard.css`.

### 2026-11-06 — Local pdfkit restore for View PFI

- `pdfkit` / `@types/pdfkit` were in package.json but missing from local `node_modules`, so `/api/orders/[id]/pfi` failed with Module not found on localhost (production had the dep). Reinstalled locally.

### 2026-11-06 — Review fuel cards match mockup

- Fixed Review step PMS/AGO containers: solid rounded icon tiles, stacked title/subtitle, large navy volume, right-side translucent watermark (not icons stacked under litres).

### 2026-11-06 — Order Tracking Dashboard redesign (Implementation 07)

- Rebuilt `/dealer/orders/[id]` to match approved Order Tracking mockup: shared forecourt hero, Back to Orders, floating white 7-stage tracker card, light Order Details + Documents columns.
- Preserved `dealerTrackerSteps` status mapping, PFI view link, payment form, find/prev/next nav, and dealer-scoped order fetch. Shared `DealerShell` header untouched.
- Files: `orders/[id]/page.tsx`, `order-tracking.css`, `payment-form.tsx` class hooks.

### 2026-11-06 — Crystal-clear dealer hero banner asset

- Hero banner composed from official `forecourt-sunset.png` (3840×560); settled framing farther zoom + left shift.
- Clarity fix: removed Gaussian blur / heavy seams; export lossless PNG `forecourt-hero-banner-v2.png` + light unsharp; CSS `?v=7`.

### 2026-11-06 — Shared hero photo crop nudge

- Forced identical forecourt crop via shared `dealerHeroPhotoStyle` / CSS tokens (superseded by panoramic swap above).

### 2026-11-06 — Review Fuel Order redesign (Implementation 06)

- Review step UI matches approved mockup: hero copy, wizard done/active states + progression rail, Confirm Order Details (station/delivery tiles, PMS/AGO volume cards, total strip, ready panel, Edit Order Details).
- Same shared hero banner + white Order Summary / What happens next; submission logic unchanged.

### 2026-11-06 — Create Fuel Order redesign (Implementation 05)

- Rebuilt `/dealer/orders/new` to match approved Place Order mockup: cinematic forecourt hero, floating 3-step wizard cards, light Station & Delivery / Fuel Requirements cards, white Order Summary with live EPRA+VAT estimate, What happens next timeline.
- Shared `DealerShell` header untouched (Orders remains active). New CSS: `dealer-place-order.css`; form rewritten in `place-order-form.tsx`; page passes station `code` for pricing.
- Preserved station/date/qty/quick qty, review→submit wizard, `placeOrderAction`, submission key, and validation.

### 2026-11-06 — Shared dealer hero crop + height

- Locked Dashboard, Orders, and legacy `.dp-hero` (order detail) to shared tokens `--dp-hero-height: 280px` and `--dp-hero-photo-position: center 18%` so the canopy Trinitynrg logo is fully visible and heights match.
- Order detail hero image switched to `forecourt-sunset.png` (same as Dashboard/Orders).

### 2026-11-06 — Dealer Portal My Orders redesign (Implementation 04)

- Rebuilt `/dealer/orders`: cinematic forecourt hero, floating category tabs, search/status/date filters, premium yellow-accent table, empty states.
- Shared `DealerShell` header untouched; hero uses `forecourt-sunset.png` (same asset as Dashboard).
- Files: `dealer-orders.css`, `orders-management.tsx`, `orders/page.tsx`; tab labels in `dealer-views.ts` aligned to mockup.
- Real order data/filters preserved (`dealerOrderViewWhere`); View PFI only when a PFI exists.

### 2026-10-13 — Lock trial source-location External IDs per warehouse

- Added `ACTIVE_SOURCE_LOCATION_EXTERNAL_IDS`: PMS LOCAL quant External ID for Eldoret / Nakuru / Kisumu / Lake Oil.
- Local `.env` set `ODOO_MODE=live` for dealer portal quotation trial (not committed).

### 2026-10-13 — Retail Users edit/delete + additional Super Admin

- Active/Pending Users ⋮ menu: Edit (modal) and Delete for `SUPER_ADMIN` sessions.
- New `PATCH`/`DELETE` `/api/retail/users/[id]` (last Super Admin protected; self-delete blocked).
- Script `scripts/ensure-additional-super-admin.ts` (+ `production:ensure:super-admin`) to create another ACTIVE INTERNAL SUPER_ADMIN without emptying the User table.
- Protected Super Admins (`admin@…`, `executive.admin@…`) can only be deleted by `admin@trinityenergyltd.com` (API + UI).

### 2026-10-12 — Dealer portal Messaging matches TRI staff Messaging

- `/dealer/messaging` now uses the same dark 3-column UI as staff (hero, filters, New Chat, contact intelligence, composer).
- `MessagingApp` always renders the staff layout; dealer variant only changes deep-links (`/dealer/orders`, `/dealer/dashboard`).
- Shared `retail-messaging.css` shell (`.rm--dealer`) for station hero + workspace height inside the dealer portal.

### 2026-10-12 — Retail Messaging glassy-blue redesign

- Rebuilt `/intelligence/retail/messaging` as a three-column glassy workspace (conversations / chat / dealer context).
- Cinematic station hero + IntelligenceBackground; search + All/Dealers/Internal/Unread filters.
- Context API loads peer profile, recent dealer orders, and shared PFI/order documents (authorized downloads).
- Preserved Pusher realtime, directory New Chat, send/receipts; dealer portal Messaging now matches staff 3-column dark UI.
- Glass panels: near-transparent fill (~0.14), light blur (6px); chat column widened, contact panel narrowed.
- Messaging + Users: solid Analytics tokens (`#0a192f` canvas, `#122a4a` cards); retail layout suppresses IntelligenceBackground in React (not CSS-only); Messaging hero matches Analytics plane.
- Messaging: staff grid shell transparent so chat/contact gaps show station hero (no navy strip over the image).
- Faster first paint: SSR conversation list (staff + dealer), leaner unread query, parallel context/orders/files; contact panel seeds from list immediately.
- Contact intelligence: removed top station banner; circular station avatar only.
- Contact panel: extra top padding (inline + CSS) so the avatar circle is not clipped by the panel edge; forced overflow visible/auto after stale HMR misses.
- Fix Messaging hydration mismatch: pin time/date formatters to `en-GB` + 24h (`hour12: false`) so SSR and client match.

### 2026-10-12 — Retail Users glassy-blue redesign

- Rebuilt `/intelligence/retail/users` to match premium glass mockup (side-by-side invite cards, Secure Access chip, Pending/Active panels).
- New `retail-users.css`; page canvas locked to Analytics `#0a192f` (same as Messaging).
- Preserved dealer/staff invite APIs; added search + type filter; users API returns `department` + `lastLoginAt`.
- Invite staff watermark silhouettes: moved into header row (top-right), sized ~72×36 so form fields no longer cover them.

### 2026-10-12 — Recent Orders 3-row viewport + Top Stations stretch

- Recent Orders table body fixed to 3-row height (empty or full); rows beyond 3 scroll inside the card.
- Body columns `align-items: stretch`; Top Stations flex-grows so its bottom matches Recent Orders.

### 2026-10-09 — Retail Analytics mockup match (KPI icons + hero scale)

- KPI cards: large solid-color icons on the left; label / value+sparkline / delta stacked beside (mockup layout).
- Hero photo: fixed ~228×52% right plane with soft left/bottom fade (does not stretch with page).
- KPIs sit ~16px under welcome subtitle; sidebar unchanged.

### 2026-10-09 — Retail Analytics layout fix (sidebar + hero clip)

- Reverted wrapping KPIs inside the hero band (that made the photo a full-page background).
- Hero is short (copy-height only); image clipped inside it; opaque cards; sidebar z-index restored.
- KPI row remains tight under the welcome subtitle (~16px gap).

### 2026-10-09 — Retail Analytics hero bleed + dealer canvas

- Retail shell/page canvas switched to dealer portal `#0a192f` (removed mismatched navy).
- Analytics hero: flush top/right soft-bleed (no framed container); dual left+bottom fade; taller scale.
- KPI/body keep 24px gutters; cards use dealer-style glass panels.

### 2026-10-09 — Production dealer portal bootstrap

- Added `scripts/bootstrap-production-dealer.ts` + `production:bootstrap:dealer` (gated like staff bootstrap).
- Creates ACTIVE `DEALER` / `DEALER_ADMIN` with org+station from invite catalog (default Kitanga/MEMISI).
- Staff `SUPER_ADMIN` cannot sign in at `/dealer/login` — dealer portal requires `accountType=DEALER`.
- Updated `run-with-production-env.ts` and `.env.example` docs. Password never logged or committed.

### 2026-10-09 — TRI header search aligned to mockup (right cluster)

- Moved search into a right-aligned `tri-header__actions` group with notifications, user chip, and logout.
- Search is now long (`min ~16rem`, up to ~34rem / 42vw) and sits flush against the right controls with dividers, matching the mockup.

### 2026-10-09 — TRI staff header declutter (match mockup)

- Removed primary/admin nav links from `AppShell` header (Dashboard, Modules, Retail Interface, AI Note Taker, Presentations, Users, Activity).
- Header now: Trinity logo → TRI / Executive Platform → (spacer) → long search → notifications → user chip → logout.
- Module cards / in-page links remain the way to reach modules (navigation not deleted from the product, only from the top bar).

### 2026-10-09 — Local `.env` pointed at Neon production

- Replaced local SQLite `DATABASE_URL` with Neon **production** pooled URL (`ep-quiet-wildflower-zaag2pmh-pooler`).
- Set `DIRECT_URL` to the matching **non-pooler** production host (both URLs pasted by operator were pooler; DIRECT_URL corrected for Prisma).
- **Not committed** (`.env` is gitignored). Caution: `npm run dev` now reads/writes the production database.

### 2026-10-09 — WIP documentation + single local commit

- Added this changelog and Cursor rule to keep documenting and amending one local commit until push.
- Bundled all Odoo External ID mapping work listed above into the first WIP commit on `feature/odoo-external-id-mapping`.
- Fixed `.gitignore`: removed blanket `.env*` that would ignore `.env.example`; kept explicit secret env patterns.

<!-- Add newer entries above this line (newest first under Entry log). -->

---

## 2026-10-09 — Retail Interface + invites + realtime messaging

### Goal
Rebuild Retail Interface as a TRI dark-blue dealer-style workspace with Dashboard / Users / Messaging; station-first dealer invites; portal-specific activation; WhatsApp-like messaging on Neon + Pusher.

### Schema
- Migration `prisma/migrations/20261009140000_retail_messaging_external_ids/`
- `DealerOrganization.odooPartnerExternalId`
- `Station.tradingName`, `odooPartnerExternalId`, `odooStationExternalId`
- Models: `Conversation`, `ConversationParticipant`, `Message`, `MessageReceipt`

### Catalog / Odoo
- `src/lib/dealers/station-invite-catalog.ts` (+ unit tests)
- Live partner resolve prefers External ID (`live-client.ts` + `types.ts` + order sync)

### Retail shell
- Routes under `/intelligence/retail` (dashboard, users, messaging)
- `/intelligence/reports` redirects to retail
- Module launcher href updated

### Invites / activate
- `POST /api/retail/invite/dealer`, `POST /api/retail/invite/staff`
- `/dealer/activate` + improved `/intelligence/activate` (login-grade password UI)
- Middleware allows public dealer activate

### Messaging
- REST under `/api/messaging/*` + Pusher auth/typing
- Shared `MessagingApp` in retail + `/dealer/messaging` nav

### Env
- `.env.example`: Pusher + Resend notes

### Migrate (gated — do not run prod until approved)
1. Staging: `npm run staging:migrate:deploy`
2. Prod only after approval:
   `TRI_CONFIRM_PRODUCTION_ENDPOINT=ep-quiet-wildflower-zaag2pmh TRI_ALLOW_PRODUCTION_MIGRATE=1 npm run production:migrate:deploy`


### Production migrate (2026-10-09)
- Applied `20261009140000_retail_messaging_external_ids` to production Neon `ep-quiet-wildflower-zaag2pmh` after operator approval (preflight + status + deploy).
- Staging already had this migration; production schema now matches Retail Interface / messaging models.

### 2026-10-09 — Retail Analytics dashboard mockup match
- Rebuilt `/intelligence/retail` Analytics UI to match TRI dashboard mockup (hero station image, KPI cards + sparklines, order trend, status donut, recent orders table, top stations).
- Sidebar label **Analytics** with gold active border + bar-chart icon.
- Hero asset: `public/assets2/img/retail/dashboard-hero-station.jpg`.

### 2026-10-09 — Retail Analytics spacing fix
- Removed double padding from AppShell `tri-main` (full-bleed retail workspace).
- Tightened hero/KPI/chart vertical rhythm to a single 14px gap; compact KPI padding; seamless hero bleed using Trinity station hero.

### 2026-10-09 — Retail Analytics full-bleed layout fix
- Root cause: `.rad { max-width: 1280px }` + AppShell `tri-main` width cage left empty navy on the right and shrank widgets.
- Added `AppShell fullBleed` / `.tri-main--bleed`; removed content max-width; cards span full content column; larger type/KPI scale; taller seamless hero.

### 2026-10-09 — Retail Analytics mockup layout restructure
- DOM: single locked 2-col body (Trend+Orders | Status+Stations) instead of separate mid/bottom grids.
- Hero: station photo as soft right background bleed (not framed card); 20px gutters; denser KPI/card padding.

### 2026-10-09 — Prisma Neon pool timeout fix
- Cap Prisma pool (`connection_limit`/`pool_timeout`/`pgbouncer`) for Neon pooler; reduce retail dashboard parallel query fan-out.

### 2026-11-06 — Dealer Portal My Orders redesign (Implementation 04)
- Rebuilt `/dealer/orders` to match approved Orders mockup: cinematic forecourt hero, floating category tabs, search/status/date filters, premium yellow-accent table, empty states.
- Shared `DealerShell` header unchanged; Orders nav remains active via existing primary nav.
- New: `src/app/dealer/dealer-orders.css`, `src/components/dealer/orders-management.tsx`; page uses `forecourt-sunset.png` (same as Dashboard).
- Tab labels aligned to mockup (`All Orders`, `Needs Payment`); real data via `dealerOrderViewWhere` / `toDealerOrderRow`; View PFI only when `hasPfi`.
- Follow-up: shared `--dp-hero-height` / `--dp-hero-photo-position` so Dashboard + Orders + order detail match and canopy logo is visible.

### 2026-11-06 — Order Tracking Dashboard redesign (Implementation 07)
- `/dealer/orders/[id]`: floating white 7-stage tracker, light Order Details + Documents; shared hero; header untouched; `order-tracking.css` + page rewrite.

### 2026-11-06 — Create Fuel Order redesign (Implementation 05)
- `/dealer/orders/new`: floating wizard, light form cards, white summary + EPRA/VAT estimate, timeline; `dealer-place-order.css` + rewritten `place-order-form.tsx`.
