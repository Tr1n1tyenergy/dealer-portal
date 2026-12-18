"use client";

import { RefreshCw } from "lucide-react";
import { useFormStatus } from "react-dom";

/** Must render inside the sync form so pending follows that submission. */
export function SyncFromOdooButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="scc-btn scc-btn--gold" disabled={pending} aria-busy={pending}>
      <RefreshCw size={15} strokeWidth={2.2} className={pending ? "is-spin" : undefined} aria-hidden />
      {pending ? "Syncing…" : "Sync from Odoo"}
    </button>
  );
}
