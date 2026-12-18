"use client";

import { useEffect, useId, useState } from "react";
import { ArrowRight } from "lucide-react";
import "@/app/intelligence/retail/staff-payment-confirm.css";

/**
 * Premium Confirm Payment dialog (Mockup 10).
 * Embeds the existing /payment review page so receipt + credit UI stay single-sourced.
 */
export function ConfirmPaymentModal({
  href,
  label = "Review payment",
  amountLabel,
}: {
  href: string;
  label?: string;
  amountLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const embedHref = href.includes("?") ? `${href}&embed=1` : `${href}?embed=1`;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="sod-paycard__review"
        onClick={() => setOpen(true)}
        aria-label={amountLabel ? `Review payment of ${amountLabel}` : label}
      >
        {label}
        <ArrowRight size={14} strokeWidth={2.4} aria-hidden />
      </button>

      <div className="spc-modal-root" hidden={!open} role="presentation">
        <button type="button" className="spc-backdrop" aria-label="Close dialog" onClick={() => setOpen(false)} />
        <div className="spc-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div className="spc-dialog__head">
            <div>
              <p className="spc-dialog__eyebrow">Confirm Payment</p>
              <h2 id={titleId}>Payment review &amp; credit check</h2>
            </div>
            <button type="button" className="spc-dialog__close" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          <div className="spc-dialog__body" style={{ padding: 0 }}>
            {open ? (
              <iframe
                title="Payment review"
                src={embedHref}
                style={{ width: "100%", height: "min(78vh, 42rem)", border: 0, display: "block" }}
              />
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
