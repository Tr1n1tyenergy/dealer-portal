# Depot & Operations + Stock & Inventory — completion report

**Date:** 2026-12-01  
**Screenshots:** `docs/presentations/depot-implementation/01–06-*.png`

## 1. Existing components reused

- Staff portal shell patterns / CSS (`staff-portal.css`, `staff-portal-hero.css`, `staff-home.css`, `staff-orders.css`, `staff-messages.css`, `staff-support.css`)
- Dealer `SupportTicketDetail`, `SUPPORT_CONTACT`, support constants/labels
- Messaging `MessagingApp` + messaging authz/service
- Order document download API (`/api/orders/[id]/documents/[kind]`)
- EPRA temp prices by warehouse (`EPRA_TEMP_PRICES_BY_WAREHOUSE`)
- Odoo live client + `LOADING_WAREHOUSES` / source-location External IDs
- Session helpers `requireDepot` / `requireInternal`, access `depotOrderScope` / `canActOnDepotOrder`
- Depot invite + activate flow already on Users / `/depot/activate`

## 2. New components created

- `DepotPortalShell`, `ReleaseTruckButton`
- `StockTankVisual` (SVG tanks)
- Depot FAQ content (`depot-faq.ts`)

## 3. Files created / modified (high level)

**Depot app:** `src/app/depot/**` (login, activate, portal layout, dashboard, orders, orders/[id], messaging, support, support/tickets/[id], root redirect)  
**Depot CSS / components:** `depot-*.css`, `src/components/depot/*`  
**Lib:** `src/lib/depots/*`, `src/lib/orders/actions.ts` / `service.ts` (release), `src/lib/access.ts`, `src/lib/session.ts`, `src/lib/messaging/authz.ts`, `src/lib/support/service.ts`, `src/lib/api-auth.ts`  
**Staff stock:** `src/app/intelligence/retail/(home)/stock-inventory/*`, `src/lib/integrations/odoo/warehouse-stock.ts`  
**Migration:** `prisma/migrations/20261201120000_depot_portal_release_support`

## 4. Backend endpoints

- Existing: `/api/retail/depots`, `/api/retail/invite/depot`, order document routes, messaging APIs
- Extended: `/api/support/tickets/[id]`, `.../messages`, `.../attachments/...` for dealer **or** depot
- Server actions: `releaseTruckAction`, depot support `raiseDepotTicket`

## 5. Schema / migrations

- `DealerOrderTransport.releasedAt` / `releasedById`
- `SupportTicketOrigin.DEPOT` + `SupportTicket.depotId`

## 6. Depot authorization

- Portal gated by `requireDepot` + middleware (`accountType=DEPOT` or Super Admin with permission)
- Data scoped with `depotOrderScope` / `canActOnDepotOrder(depotId)` on list/detail/release/docs
- Managers do not get dealer or staff portals by default

## 7. Order statuses used (depot-facing)

Awaiting loading: `DEPOT_DOCS_RECEIVED`, `RELEASED_TO_DEPOT`, `LOADING`, `LOADED`  
In transit: `DISPATCHED`, `IN_TRANSIT`  
Delivered: `DELIVERED`, `CLOSED`  
Labels mapped via `depotStageLabel` / `depotStageTone` (no parallel status system)

## 8. Truck release lifecycle

- Per-transport release confirmation modal → `releaseTruckToStation`
- Sets `releasedAt` / `releasedById`; idempotent if already released
- When **all** transports released (or single-truck / no-transport path), order → `IN_TRANSIT`
- **No** Odoo stock deduction / picking validate on release (by design)

## 9. Cross-portal sync

Same `DealerOrder` row: depot, dealer, and staff trackers read the same status after release.

## 10. Messaging & ticketing

- Messages: shared `MessagingApp`; DEPOT ↔ INTERNAL only
- Support: depot raise/list/FAQ/contact; tickets `origin=DEPOT` + `depotId`; detail reuses dealer ticket UI; staff Support module continues to list tickets including depot origin

## 11–14. Odoo stock

- Models: `stock.quant` (on-hand) via warehouse source locations from External ID maps; products PMS/AGO from existing fuel product mappings
- Warehouses: `KPC_NAKURU`, `KPC_ELDORET`, `KPC_KISUMU`, `LAKE_OIL_NRB` → `LOADING_WAREHOUSES` External IDs
- Aggregation: sum quants for PMS/AGO at warehouse internal locations; litres via existing UoM assumptions in `warehouse-stock.ts`
- UI: unavailable ≠ zero; status reflects connected / mock / unconfigured / error
- Verified live read on screenshot: KPC Nakuru PMS 33,002 L / AGO 35,000 L / total 68,002 L with **Connected to Odoo**

## 15. Tests

- Existing: `depot-invite.test.ts`, `depot-access.db.test.ts`, document-access depot kinds
- Manual: depot login → home/orders/detail/messaging/support; staff stock page with live Odoo (screenshots below)
- `tsc --noEmit` clean after support/stock fixes

## 16. Screenshots

| # | File | Page |
|---|------|------|
| 1 | `01-depot-home.png` | Depot Home |
| 2 | `02-depot-orders.png` | Depot Orders |
| 3 | `03-depot-order-detail.png` | Order detail + multi-truck release |
| 4 | `04-depot-messages.png` | Messages (empty inbox until chats exist) |
| 5 | `05-depot-support.png` | Support centre |
| 6 | `06-staff-stock-inventory.png` | Staff Stock & Inventory |

## 17. Outstanding / config notes

- Local demo depot user: `depot.manager@kpcnakuru.example` / `DepotDemo2026!` (not production)
- Messaging empty until depot↔staff conversations are started
- Demo order documents may be pending until real booking docs are attached
- After Prisma schema changes, **restart** `npm run dev` so Turbopack picks up the client (stale client caused transient `depotId` errors)

## 18. Mockup deviations (intentional)

- Support structure follows dealer Support Centre (left nav + table) more than the single-table mockup, while keeping KPI strip / Raise CTA / What Happens Next
- Messages empty-state still mentions “dealer” in shared MessagingApp copy in places
- Stock tanks are SVG illustrations with **fixed decorative fill**, not % of invented capacity (per spec §13.4)
- “Released” is not a separate top-level order status; release is per-truck then order → On the Way / `IN_TRANSIT`
