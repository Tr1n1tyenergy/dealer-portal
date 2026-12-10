# KPC delivery processing — completion report

**Date:** 2026-12-09  
**Branch:** `feature/kpc-delivery-processing`

## A. Existing workflow audit

Confirm & Receipt called `odoo.fulfillPaidOrder`, which booked the SO, **validated** the OUT picking with ordered litres as Vol @20, created/posted the invoice, sent eTIMS, and pulled all PDFs. TRI then walked statuses through `WAITING_KRA_*` to `DEPOT_DOCS_RECEIVED` and allowed truck release.

**Separation:** booking now uses `bookFuelOrder` only (SO + allocation wizard + gate/loading/sale PDFs). Validate / invoice / eTIMS run only from depot `processKpcDelivery` after KPC submission.

## B. Verified Odoo mapping

See [docs/odoo-kpc-delivery-field-mapping.md](odoo-kpc-delivery-field-mapping.md).

| UI | Technical |
|----|-----------|
| Is Depot | `stock.picking.is_depot` |
| Is VOL @20 | `stock.picking.is_volume_obs` |
| Vol @20 (line) | `stock.move.vol_at_20` |
| Upload Delivery Documents | `stock.picking.mandatory_document` + `mandatory_document_name` |
| Sales HOD send/approve | `action_send_for_approval` → `action_approve_picking` |
| Stock Accountant | `button_validate` (requires `approved`) |

## C. Revised workflow

Payment confirmed → `bookFuelOrder` → `ORDER_BOOKED` → `DEPOT_DOCS_RECEIVED` → depot enters Vol @20 + BOL → review modal → `OrderDeliveryProcess` → Odoo update/HOD/validate/invoice/eTIMS → publish docs → `LOADING` → Release Truck → On the Way → Delivered.

## D. Frontend

- [`kpc-delivery-panel.tsx`](../src/components/depot/kpc-delivery-panel.tsx) — awaiting / processing / read-only, review + success modals  
- [`depot/.../orders/[id]/page.tsx`](../src/app/depot/(portal)/orders/[id]/page.tsx) — wired panel, gated trucks, tracker labels  
- CSS in `depot-order-detail.css`

Visual screenshot acceptance against mockups still recommended on a live depot order after deploy.

## E. Backend

- Prisma: `OrderKpcDeliveryDraft`, `OrderDeliveryProcess`  
- [`kpc-delivery.ts`](../src/lib/orders/kpc-delivery.ts) — draft, submit, durable `runDeliveryProcess`, ack  
- [`live-client.ts`](../src/lib/integrations/odoo/live-client.ts) — `bookFuelOrder`, `processKpcDelivery`, `applyKpcDetailsToPicking`, `approveFuelPicking`  
- Release rejects `DEPOT_DOCS_RECEIVED` unless legacy eTIMS already present  

## F. Emails

Uses existing lifecycle outbox (`submitKpcDelivery`, `LOADING` on completion, plus booking status emits). Fine-grained intermediate Odoo stage emails can be added as dedicated event types without a second mailer.

## G. Files (primary)

`live-client.ts`, `types.ts`, `client.ts`, `service.ts`, `kpc-delivery.ts`, `actions.ts`, `kpc-delivery-panel.tsx`, depot order page + CSS, `orders-tracker.ts`, `home.ts`, `document-access.ts`, document route, `state-machine.ts`, `booking.db.test.ts`, schema + migration, mapping + this report.

## H. Database

Migration `20261209180000_kpc_delivery_processing` — **applied** to staging and production Neon.

## I. Testing

| Area | Result |
|------|--------|
| `tsc --noEmit` | Pass |
| `state-machine.test.ts` | Pass |
| Booking DB tests | Skipped (no `*_test` DB in this session) |
| Live Odoo HOD/validate/eTIMS on a real picking | **Not executed** here — requires controlled live order |
| Visual mockup screenshots | **Not executed** here |

## J. Production readiness

- Deploy this branch to Vercel Production (code not on `main` until merge).  
- Vercel already has live Odoo credentials.  
- Smoke: Confirm & Receipt → depot sees Booked + KPC form (no eTIMS yet) → submit → Loading + eTIMS.  
- Blocker until deploy: depot UI and Odoo split only exist on `feature/kpc-delivery-processing`.
