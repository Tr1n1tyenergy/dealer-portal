/**
 * Gate for standalone advance-payment receipting.
 *
 * Read-only fields_get on account.payment (Trinity production, 2026-12-16):
 * - sale_order_id: many2one sale.order, required false
 * - is_prepayment: "Treat as Customer Prepayment", required false
 *
 * createPaymentDraft already sets is_prepayment and omits sale_order_id when none is passed.
 * No live payment was posted to confirm action_post. If a custom constraint rejects a
 * post without a sale order, reviewPayment keeps the confirmation unreceipted.
 */
export function standalonePrepaymentSupported(): boolean {
  return true;
}
