"use client";

import Link from "next/link";
import { ArrowRight, ShoppingCart } from "lucide-react";
import { PayPfiPanel } from "./pay-pfi-panel";
import { usePayPfi, usePayPfiWaiting } from "./pay-pfi-context";
import "./dealer-hero-actions.css";

/**
 * Left-aligned hero CTAs matching Dashboard: Place an Order + glowing Pay.
 * Pay comes from the nearest PayPfiProvider: the layout's (the dealer's owed PFIs) or an order page's
 * (that order only). One owed PFI opens directly; several link to Needs Payment so the dealer chooses.
 */
export function DealerHeroActions({
  showPlaceOrder = true,
}: {
  showPlaceOrder?: boolean;
}) {
  const payPfi = usePayPfi();
  const waiting = usePayPfiWaiting();
  if (!showPlaceOrder && !payPfi) return null;

  return (
    <div className="dp-hero-actions">
      {showPlaceOrder ? (
        <Link href="/dealer/orders/new" className="dp-hero-actions__place">
          <ShoppingCart size={16} strokeWidth={2.2} aria-hidden />
          Place an Order
        </Link>
      ) : null}
      {payPfi && waiting > 1 ? <PayListLink count={waiting} /> : payPfi ? <PayPfiPanel {...payPfi} variant="inline" /> : null}
    </div>
  );
}

/** With several PFIs owed, Pay lists them (Needs Payment) instead of guessing which one. */
export function PayListLink({ count }: { count: number }) {
  return (
    <div className="pay-cta pay-cta--inline">
      <Link href="/dealer/orders?view=payment" className="pay-cta__btn">
        Pay a PFI · {count} waiting
        <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
      </Link>
    </div>
  );
}
