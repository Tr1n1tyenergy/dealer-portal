"use client";

import { createContext, useContext } from "react";
import type { PayPfiPanelProps } from "./pay-pfi-panel";

const OwedPfisContext = createContext<PayPfiPanelProps[]>([]);

/** `owed`: the PFIs the hero Pay offers — all the dealer owes, or just one order's on that order's page. */
export function PayPfiProvider({ owed, children }: { owed: PayPfiPanelProps[]; children: React.ReactNode }) {
  return <OwedPfisContext.Provider value={owed}>{children}</OwedPfisContext.Provider>;
}

export function useOwedPfis() {
  return useContext(OwedPfisContext);
}
