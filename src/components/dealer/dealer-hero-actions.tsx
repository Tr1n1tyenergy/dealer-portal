"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ShoppingCart } from "lucide-react";
import { heroPay } from "@/lib/dealer/pay-pfi";
import { PayPfiPanel } from "./pay-pfi-panel";
import { useOwedPfis } from "./pay-pfi-context";
import "./dealer-hero-actions.css";

/** Left-aligned hero CTAs matching Dashboard: Place an Order + glowing Pay. */
export function DealerHeroActions({
  showPlaceOrder = true,
}: {
  showPlaceOrder?: boolean;
}) {
  return (
    <div className="dp-hero-actions">
      {showPlaceOrder ? (
        <Link href="/dealer/orders/new" className="dp-hero-actions__place">
          <ShoppingCart size={16} strokeWidth={2.2} aria-hidden />
          Place an Order
        </Link>
      ) : null}
      <HeroPay />
    </div>
  );
}

/**
 * The hero Pay, from the nearest PayPfiProvider: the shell's (all the dealer owes) or an order page's
 * (that order only). One owed PFI opens directly; several link to Needs Payment so the dealer chooses.
 */
export function HeroPay() {
  const pay = heroPay(useOwedPfis());
  // The open popup's PFI: a full payment empties `owed`, but its confirmation must stay until the dealer closes it.
  const [open, setOpen] = useState(pay?.kind === "pay" && pay.props.initiallyOpen ? pay.props : null);
  const props = open ?? (pay?.kind === "pay" ? pay.props : null);
  if (props) {
    return (
      <PayPfiPanel key={props.orderId} {...props} variant="inline" onOpenChange={(isOpen) => setOpen(isOpen ? props : null)} />
    );
  }
  if (!pay || pay.kind !== "list") return null;
  // With several PFIs owed, Pay lists them (Needs Payment) instead of guessing which one.
  return (
    <div className="pay-cta pay-cta--inline">
      <Link href="/dealer/orders?view=payment" className="pay-cta__btn">
        Pay a PFI · {pay.count} waiting
        <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
      </Link>
    </div>
  );
}
