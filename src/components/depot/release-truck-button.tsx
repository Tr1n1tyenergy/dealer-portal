"use client";

import { useState, useTransition } from "react";
import { Truck } from "lucide-react";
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
  const [pending, startTransition] = useTransition();

  function confirm() {
    const fd = new FormData();
    fd.set("orderId", orderId);
    if (transportId) fd.set("transportId", transportId);
    startTransition(async () => {
      await releaseTruckAction(fd);
      setOpen(false);
    });
  }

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
      {open ? (
        <div className="dp-modal" role="dialog" aria-modal="true" aria-labelledby="dp-release-title">
          <button type="button" className="dp-modal__backdrop" aria-label="Close" onClick={() => !pending && setOpen(false)} />
          <div className="dp-modal__panel">
            <h2 id="dp-release-title">Confirm Truck Release</h2>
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
              Please confirm that loading has been completed and this truck is ready to leave the depot.
            </p>
            <div className="dp-modal__actions">
              <button type="button" className="dp-btn-ghost" disabled={pending} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="dp-release-btn" disabled={pending} onClick={confirm}>
                {pending ? "Releasing…" : "Confirm Release"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
