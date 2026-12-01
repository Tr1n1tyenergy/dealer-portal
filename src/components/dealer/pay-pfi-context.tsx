"use client";

import { createContext, useContext } from "react";
import type { PayPfiPanelProps } from "./pay-pfi-panel";

const PayPfiContext = createContext<PayPfiPanelProps | null>(null);
const PayPfiWaitingContext = createContext(0);

/** `value` is the PFI the Pay button opens; `waiting` is how many PFIs the dealer owes (2+ = show the list). */
export function PayPfiProvider({
  value,
  waiting = value ? 1 : 0,
  children,
}: {
  value: PayPfiPanelProps | null;
  waiting?: number;
  children: React.ReactNode;
}) {
  return (
    <PayPfiContext.Provider value={value}>
      <PayPfiWaitingContext.Provider value={waiting}>{children}</PayPfiWaitingContext.Provider>
    </PayPfiContext.Provider>
  );
}

export function usePayPfiWaiting() {
  return useContext(PayPfiWaitingContext);
}

export function usePayPfi() {
  return useContext(PayPfiContext);
}
