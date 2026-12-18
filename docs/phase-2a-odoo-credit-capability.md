# Phase 2A — Odoo customer credit capability note

**Date:** 2026-12-15  
**Environment probed:** Live Odoo via TRI API user (read + ACL checks). Financial write tests for reservation/consumption deferred to controlled staging; ACL allows create/write/unlink on ledger.

## Verified reads

| Source | Fields | Use |
|--------|--------|-----|
| `res.partner` | `prepayment_available_balance`, `prepayment_reserved_balance`, `credit_available_balance` | Available / reserved credit display |
| `credit.prepayment.ledger` | See below | Transaction history |

Partner balances are **not** raw receivables; they come from Trinity’s prepayment wallet module.

## `credit.prepayment.ledger`

**Transaction types:** `deposit`, `reservation`, `reservation_release`, `consumption`, `refund`, `reversal`, `adjustment_in`, `adjustment_out`  
**State:** `posted` \| `cancelled`  
**Key links:** `partner_id`, `commercial_partner_id`, `payment_id`, `sale_order_id`, `amount`, `signed_amount`, `balance_after`, `allocation_scope` (`parent` \| `sub_account` \| `project`)

**ACL (API user):** read/write/create/unlink = **true**

**Production sample (Dec 2026):** Posted rows are almost all `deposit` with `payment_id` and **no** `sale_order_id`. No `reservation` / `consumption` / SO-linked rows observed yet.

## TRI payment write path (existing)

`account.payment` drafts set `is_prepayment: true` and `sale_order_id` when known so booking can see SO-linked prepayment. That remains the primary **inbound** funding path.

## Phase 2A write strategy

1. **Surplus after amend / overpay:** Treat excess verified receipts (`R − V`) as eligible once Odoo partner `prepayment_available_balance` reflects it (SO-linked prepayment that exceeds revised SO value typically frees into available). Persist a Neon `CustomerCreditTransaction` (`AMENDMENT_SURPLUS` / `OVERPAYMENT_SURPLUS`) for audit; do **not** create a second receipt.
2. **Cross-order allocation:** Create a posted `credit.prepayment.ledger` row with `transaction_type=reservation`, `sale_order_id`, `partner_id`, `amount`, `allocation_scope=parent`, `source_ref` = TRI idempotency key. Mirror in Neon `CreditAllocation` (`COMMITTED`). Booking eligibility uses **R + A** (committed allocation), never raw C alone.
3. **If ledger create fails:** Keep read-only UI; do not book on C; surface failure for retry.

## Explicit non-claims

- No early final invoice for allocation.
- No automatic HOD quotation approval.
- Standalone advance payment UI (Mockups 08/09/12) not implemented; deposit recognition from Odoo still works for display.
