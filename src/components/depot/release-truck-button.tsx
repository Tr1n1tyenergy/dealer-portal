"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Truck, X } from "lucide-react";
import { releaseTruckAction } from "@/lib/orders/actions";

export function ReleaseTruckButton({
  orderId,
  orderReference,
  transportId,
  truckPlate,
  driverName,
  depotName,
  disabled,
  label = "Release Truck",
  className,
}: {
  orderId: string;
  orderReference: string;
  transportId: string | null;
  truckPlate: string;
  driverName: string;
  depotName: string;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function confirm() {
    const fd = new FormData();
    fd.set("orderId", orderId);
    if (transportId) fd.set("transportId", transportId);
    startTransition(async () => {
      await releaseTruckAction(fd);
      setOpen(false);
    });
  }

  const dialog =
    open && mounted
      ? createPortal(
          <div className="dp-modal" role="dialog" aria-modal="true" aria-labelledby="dp-release-title">
            <button
              type="button"
              className="dp-modal__backdrop"
              aria-label="Close"
              onClick={() => !pending && setOpen(false)}
            />
            <div className="dp-modal__panel">
              <header className="dp-modal__head">
                <span className="dp-modal__icon" aria-hidden>
                  <Truck size={18} strokeWidth={2.2} />
                </span>
                <div className="dp-modal__head-text">
                  <p className="dp-modal__eyebrow">Depot operations</p>
                  <h2 id="dp-release-title">Confirm truck release</h2>
                </div>
                <button
                  type="button"
                  className="dp-modal__close"
                  aria-label="Close dialog"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                >
                  <X size={16} strokeWidth={2.2} aria-hidden />
                </button>
              </header>

              <dl className="dp-modal__facts">
                <div>
                  <dt>Order</dt>
                  <dd>{orderReference}</dd>
                </div>
                <div>
                  <dt>Truck</dt>
                  <dd>{truckPlate || "—"}</dd>
                </div>
                <div>
                  <dt>Driver</dt>
                  <dd>{driverName || "—"}</dd>
                </div>
                <div>
                  <dt>Depot</dt>
                  <dd>{depotName}</dd>
                </div>
              </dl>

              <p className="dp-modal__copy">
                Confirm that loading is complete and this truck is ready to leave the depot.
              </p>

              <div className="dp-modal__actions">
                <button
                  type="button"
                  className="dp-btn-ghost"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </button>
                <button type="button" className="dp-release-btn" disabled={pending} onClick={confirm}>
                  <Truck size={15} strokeWidth={2.2} aria-hidden />
                  {pending ? "Releasing…" : "Confirm release"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        className={className ? `dp-release-btn ${className}` : "dp-release-btn"}
        disabled={disabled || pending}
        onClick={() => setOpen(true)}
      >
        <Truck size={15} strokeWidth={2.2} aria-hidden />
        {label}
      </button>
      {dialog}
    </>
  );
}
