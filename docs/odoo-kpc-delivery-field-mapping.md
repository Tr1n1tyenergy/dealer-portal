# Verified Odoo mapping — KPC delivery processing (2026-12-09)

Read-only discovery against live Trinity Odoo (`stock.picking` form + `fields_get`). API user has **Delivery Approval / Delivery Manager**.

## Delivery after booking

| Step | Model / method | Notes |
|------|----------------|-------|
| Book SO | `sale.order` approval chain + `delivery.wizard.action_confirm` | Creates OUT `stock.picking` via `sale.delivery.line` |
| Locate picking | `sale.delivery.line` → `picking_id` | Prefer over `sale.order.picking_ids` |

## Fields (UI label → technical)

| UI | Model | Field | Type |
|----|-------|-------|------|
| Is Depot | `stock.picking` | `is_depot` | boolean |
| Is VOL @20 (checkbox that reveals Vol @20 column) | `stock.picking` | `is_volume_obs` | boolean |
| Is Volume OBS | `stock.picking` | `is_volume_20` | boolean |
| Volume OBS (header) | `stock.picking` | `v_obs` | float |
| Vol @20 (hidden when depot OUT) | `stock.move` | `vol_at_20` | float — keep **ordered** litres (Evan pattern) |
| Vol @20 (visible depot column) / Shipped Out V20 | `stock.move` | `shipped_at_20` | float — depot Vol @20 input; **required** (constraint “Shipped Out V20 cannot be zero”) |
| Volume OBS (move) | `stock.move` | `volume_obs` | float **readonly** |
| Upload Delivery Documents | `stock.picking` | `mandatory_document` | binary |
| Document Name | `stock.picking` | `mandatory_document_name` | char |

## Approval / validation (outgoing)

Custom `state` values include `waiting_approval`, `approved`, `rejected`.

| Business step | Method | Pre-state | Post-state |
|---------------|--------|-----------|------------|
| Sales HOD — send | `action_send_for_approval` | `assigned` | `waiting_approval` |
| Sales HOD — approve | `action_approve_picking` | `waiting_approval` | `approved` |
| Stock Accountant — validate | `button_validate` | `approved` (outgoing requires approved) | `done` |

Form visibility: outgoing `button_validate` is hidden unless `state == 'approved'`.

## Invoice / eTIMS (after validate)

Always **ordered** litres (finance + KRA). Depot Vol @20 is ops/reporting only via `shipped_at_20`.

Existing TRI path: `sale.advance.payment.inv` → Trinity review/approve/`action_post` → `account.move.send` with `l10n_ke_checkbox_oscu`.

## Evan Otiato reference pattern (done depot OUTs)

When temperature-corrected Vol @20 differs from ordered:

| Field | Value |
|-------|--------|
| `product_uom_qty` / `qty_done` | ordered |
| `vol_at_20` | ordered |
| `shipped_at_20` | corrected Vol @20 |
| Invoice / eTIMS qty | ordered |

Examples: `LakeO/OUT/00417` (10000 ordered / 9907 shipped), `KPCKS/OUT/00010`, `LakeO/OUT/00316`.

## TRI write sequence (processKpcDelivery)

1. Write picking `is_depot=true`, `is_volume_obs=true`, `is_volume_20=true`
2. Write each move: `shipped_at_20` = depot Vol @20; `vol_at_20` = ordered; `qty_done` = ordered
3. Write `mandatory_document` (base64) + `mandatory_document_name`
4. Read-back verify (`shipped_at_20` vs submit; `vol_at_20` vs ordered)
5. `action_send_for_approval` → `action_approve_picking` → `button_validate` (+ wizards)
6. Invoice + eTIMS on ordered litres (do **not** align invoice down to Vol @20)
