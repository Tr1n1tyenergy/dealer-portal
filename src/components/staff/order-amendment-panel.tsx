"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Coins,
  ExternalLink,
  Fuel,
  Hash,
  History,
  Hourglass,
  Info,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Settings2,
  Truck,
  Users,
  Warehouse,
  X,
  AlertTriangle,
} from "lucide-react";
import { submitOrderAmendmentAction } from "@/lib/orders/actions";
import {
  fitQuantitiesToReceiptedFunds,
  revisedExceedsReceipted,
} from "@/lib/orders/amendment/fit-to-paid";
import { amendedPfiTotals } from "@/lib/orders/amendment/pricing";
import { litresFieldDisplay, typedLitres } from "@/lib/orders/order-input";
import { formatKes } from "@/lib/orders/money";
import { centsToAmount, toCents } from "@/lib/orders/payments";
import { driverRecordLabel } from "@/lib/orders/transport";

type DriverOption = {
  id: number;
  driverName: string;
  driverNo: string;
  driverEpra: string | null;
  truckPlate: string | null;
  capacityLitres: number;
};

type Settlement = {
  receipted: string;
  pending: string;
  outstanding: string;
  orderSurplus: string;
  eligibleSettlement?: string;
  financiallyEligibleForBooking: boolean;
  externalCredit: {
    status: string;
    prepaymentAvailable: string | null;
    message: string | null;
  };
};

type WarehouseOption = {
  key: string;
  name: string;
};

type Props = {
  orderId: string;
  orderReference: string;
  dealerName: string;
  stationName: string;
  orderDateLabel: string;
  statusLabel: string;
  version: number;
  mayAct: boolean;
  canAmend: boolean;
  amendBlockedReason: string | null;
  originalPms: number;
  originalAgo: number;
  originalTotal: string | null;
  originalDriverId: number | null;
  drivers: DriverOption[];
  warehouses: WarehouseOption[];
  currentWarehouseKey: string;
  actorLabel?: string;
  /** Verified receipted payments (R) — drives paid-aware amend. */
  receiptedCents?: number;
  receiptedLabel?: string | null;
  unitPricePms?: string | null;
  unitPriceAgo?: string | null;
};

type Step = "closed" | "edit" | "review" | "processing" | "success" | "failed";

const STAGE_ORDER = [
  "VALIDATE",
  "UPDATE_QUOTATION",
  "REGENERATE_PFI",
  "EVALUATE_FUNDS",
  "BOOKING",
  "SYNC_NOTIFY",
] as const;

const STAGE_LABELS: Record<string, string> = {
  VALIDATE: "Validate Amendment",
  UPDATE_QUOTATION: "Update Odoo Quotation",
  REGENERATE_PFI: "Regenerate Pro Forma Invoice (PFI)",
  EVALUATE_FUNDS: "Recalculate Payments & Customer Credit",
  BOOKING: "Check Booking Eligibility",
  SYNC_NOTIFY: "Distribute Documents & Notifications",
  DONE: "Complete",
};

const STAGE_DETAILS: Record<string, string> = {
  VALIDATE: "Validating quantities, driver, capacity and eligibility",
  UPDATE_QUOTATION: "Updating draft quotation lines and totals in Odoo",
  REGENERATE_PFI: "Creating revised Pro Forma Invoice",
  EVALUATE_FUNDS: "Recalculating settlement against revised order value",
  BOOKING: "Checking funds coverage and booking eligibility",
  SYNC_NOTIFY: "Sending notifications and distributing documents",
};

export function OrderAmendmentPanel(props: Props) {
  const [step, setStep] = useState<Step>("closed");
  const [pms, setPms] = useState(props.originalPms);
  const [ago, setAgo] = useState(props.originalAgo);
  const [driverId, setDriverId] = useState(props.originalDriverId ?? props.drivers[0]?.id ?? 0);
  const [warehouseKey, setWarehouseKey] = useState(props.currentWarehouseKey);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    revisedTotal: string;
    delta: number;
    settlement: Settlement;
    totalQty: number;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [processId, setProcessId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [processStatus, setProcessStatus] = useState<{
    status: string;
    stage: string;
    stageJson: Record<string, { status: string; detail?: string }>;
    lastError: string | null;
    result: {
      settlement: Settlement;
      bookingOutcome: string;
      financialOutcome: string;
      revisedTotal: string;
      pfiNumber: string | null;
      pfiRevision: number | null;
      odooQuotationNumber: string | null;
    } | null;
  } | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const selectedDriver = props.drivers.find((d) => d.id === driverId) ?? null;
  const selectedWarehouse =
    props.warehouses.find((w) => w.key === warehouseKey) ??
    props.warehouses.find((w) => w.key === props.currentWarehouseKey) ??
    props.warehouses[0] ??
    null;
  const originalWarehouse =
    props.warehouses.find((w) => w.key === props.currentWarehouseKey) ?? selectedWarehouse;
  const warehouseChanged = warehouseKey !== props.currentWarehouseKey;
  const totalQty = Math.max(0, Math.floor(pms)) + Math.max(0, Math.floor(ago));
  const receiptedCents = Math.max(0, props.receiptedCents ?? 0);
  const originalTotalCents = toCents(props.originalTotal) ?? 0;
  const hasReceiptedFunds = receiptedCents > 0;
  const isPartiallyFunded = hasReceiptedFunds && originalTotalCents > receiptedCents;
  const frozenLines = useMemo(
    () => [
      {
        product: "PMS" as const,
        quantityLitres: props.originalPms,
        unitPriceExVat: props.unitPricePms ?? null,
      },
      {
        product: "AGO" as const,
        quantityLitres: props.originalAgo,
        unitPriceExVat: props.unitPriceAgo ?? null,
      },
    ],
    [props.originalPms, props.originalAgo, props.unitPricePms, props.unitPriceAgo]
  );
  const fitPreview = useMemo(() => {
    if (!hasReceiptedFunds) return null;
    return fitQuantitiesToReceiptedFunds({
      currentLines: frozenLines,
      targetTotalCents: receiptedCents,
    });
  }, [hasReceiptedFunds, frozenLines, receiptedCents]);

  /** Instant client-side PFI (same engine as dealer place-order) — updates as litres are typed. */
  const liveEstimate = useMemo(() => {
    const pmsQty = Math.max(0, Math.floor(Number(pms) || 0));
    const agoQty = Math.max(0, Math.floor(Number(ago) || 0));
    if (pmsQty + agoQty <= 0) return null;
    try {
      const totals = amendedPfiTotals({
        currentLines: frozenLines,
        revised: [
          { product: "PMS", quantityLitres: pmsQty },
          { product: "AGO", quantityLitres: agoQty },
        ],
      });
      const totalCents = toCents(totals.total) ?? 0;
      return {
        pms: pmsQty,
        ago: agoQty,
        total: totals.total,
        totalCents,
        surplusCents: hasReceiptedFunds ? Math.max(0, receiptedCents - totalCents) : 0,
        exceedsReceipted: hasReceiptedFunds && totalCents > receiptedCents,
      };
    } catch {
      return null;
    }
  }, [pms, ago, frozenLines, hasReceiptedFunds, receiptedCents]);

  /** With receipted funds, revised V must stay ≤ R — surplus becomes customer credit. */
  const exceedsReceipted = Boolean(hasReceiptedFunds && liveEstimate?.exceedsReceipted);
  const projectedSurplusCents = liveEstimate?.surplusCents ?? 0;
  const displayRevisedTotal = liveEstimate?.total ?? preview?.revisedTotal ?? null;

  const openEdit = () => {
    // Partial payment: open already fitted to max funded mix (not the unpaid original litres).
    if (isPartiallyFunded && fitPreview) {
      setPms(fitPreview.pms);
      setAgo(fitPreview.ago);
    } else {
      setPms(props.originalPms);
      setAgo(props.originalAgo);
    }
    setDriverId(props.originalDriverId ?? props.drivers[0]?.id ?? 0);
    setWarehouseKey(props.currentWarehouseKey);
    setReason("");
    setError(null);
    setPreview(null);
    setProcessId(null);
    setProcessStatus(null);
    setConfirming(false);
    setStep("edit");
  };

  const applyFitToPaid = () => {
    if (!fitPreview) {
      setError("Could not calculate stock quantities for the receipted amount.");
      return;
    }
    setPms(fitPreview.pms);
    setAgo(fitPreview.ago);
    setError(null);
  };

  const closeAll = () => {
    setStep("closed");
    setConfirming(false);
    if (processStatus?.status === "COMPLETED") {
      window.location.reload();
    }
  };

  const stageStatus = (key: string) => {
    const fromServer = processStatus?.stageJson?.[key]?.status;
    if (fromServer) return fromServer;
    // Keep Validate continuously running from Confirm until the first real stage
    // payload arrives — avoids pending flash between submit return and first poll.
    const hasAnyStage = Boolean(
      processStatus?.stageJson && Object.keys(processStatus.stageJson).length > 0
    );
    if (step === "processing" && !hasAnyStage) {
      return key === "VALIDATE" ? "running" : "pending";
    }
    return "pending";
  };

  const completedStageCount = STAGE_ORDER.filter((key) => {
    const st = stageStatus(key);
    return st === "completed" || st === "skipped";
  }).length;
  const progressPct = Math.min(100, Math.round((completedStageCount / STAGE_ORDER.length) * 100));

  const lines = useMemo(
    () => [
      { product: "PMS" as const, quantityLitres: Math.max(0, Math.floor(Number(pms) || 0)) },
      { product: "AGO" as const, quantityLitres: Math.max(0, Math.floor(Number(ago) || 0)) },
    ],
    [pms, ago]
  );

  const runPreview = useCallback(async () => {
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${props.orderId}/amendment/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not calculate revised value.");
      setPreview({
        revisedTotal: data.revisedTotal,
        delta: data.delta,
        settlement: data.settlement,
        totalQty: data.totalQty,
      });
    } catch (e) {
      setPreview(null);
      setError(
        e instanceof Error
          ? e.message === "Load failed" || /fetch|network|failed to fetch/i.test(e.message)
            ? "Could not reach the server for a revised value. Try again."
            : e.message
          : "Preview failed"
      );
    } finally {
      setPreviewLoading(false);
    }
  }, [lines, props.orderId]);

  useEffect(() => {
    if (step !== "edit" && step !== "review") return;
    const t = setTimeout(() => void runPreview(), 350);
    return () => clearTimeout(t);
  }, [step, runPreview]);

  // Lock page scroll while the modal is open — prevents the blue backdrop “stacking”
  // look when the page behind the overlay scrolls.
  useEffect(() => {
    if (step === "closed") return;
    const { body, documentElement } = document;
    const prevBody = body.style.overflow;
    const prevHtml = documentElement.style.overflow;
    body.style.overflow = "hidden";
    documentElement.style.overflow = "hidden";
    return () => {
      body.style.overflow = prevBody;
      documentElement.style.overflow = prevHtml;
    };
  }, [step]);

  useEffect(() => {
    if (step !== "review" && step !== "processing" && step !== "success" && step !== "failed") return;
    overlayRef.current?.scrollTo({ top: 0 });
    dialogRef.current?.scrollIntoView({ block: "start" });
  }, [step]);

  useEffect(() => {
    if (step !== "processing" || !processId) return;
    let cancelled = false;
    let consecutiveFailures = 0;
    const tick = async () => {
      try {
        const res = await fetch(`/api/orders/${props.orderId}/amendment?processId=${processId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data = await res.json();
        consecutiveFailures = 0;
        if (cancelled || !data.process) return;
        setProcessStatus(data.process);
        setError((prev) => (prev?.startsWith("Lost connection") ? null : prev));
        if (data.process.status === "COMPLETED") setStep("success");
        else if (data.process.status === "FAILED") setStep("failed");
      } catch {
        // Safari reports aborted/restarted requests as TypeError "Load failed".
        // Never let that become an unhandled rejection that crashes the page.
        consecutiveFailures += 1;
        if (!cancelled && consecutiveFailures >= 8) {
          setError("Lost connection while processing. Keep this window open — retrying…");
        }
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [step, processId, props.orderId]);

  const goReview = () => {
    if (props.amendBlockedReason) {
      setError(props.amendBlockedReason);
      return;
    }
    if (!reason.trim()) {
      setError("Provide a reason for the amendment before reviewing.");
      reasonRef.current?.focus();
      reasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!liveEstimate && (!preview || previewLoading)) {
      setError("Wait for the revised order value to finish calculating.");
      return;
    }
    const revisedForCap = liveEstimate?.total ?? preview?.revisedTotal;
    if (hasReceiptedFunds && revisedExceedsReceipted(revisedForCap, receiptedCents)) {
      setError(
        `Revised order value exceeds receipted funds (${formatKes(props.receiptedLabel ?? centsToAmount(receiptedCents))}). Reduce quantities so the order is at or below what was paid — the remainder becomes customer credit.`
      );
      return;
    }
    if (!preview || previewLoading) {
      setError("Wait for the revised order value to finish calculating.");
      return;
    }
    setError(null);
    setStep("review");
  };

  const confirm = async () => {
    setError(null);
    if (props.amendBlockedReason) {
      setError(props.amendBlockedReason);
      return;
    }
    if (!driverId) {
      setError("Select a driver.");
      return;
    }
    // Show processing UI immediately — submit action can take a while before processId returns.
    setConfirming(true);
    setProcessId(null);
    setProcessStatus({
      status: "QUEUED",
      stage: "VALIDATE",
      stageJson: { VALIDATE: { status: "running" } },
      lastError: null,
      result: null,
    });
    setStep("processing");
    try {
      const result = await submitOrderAmendmentAction({
        orderId: props.orderId,
        expectedVersion: props.version,
        reason: reason.trim(),
        lines,
        driverRecordIds: [driverId],
        warehouseKey,
      });
      if (!result.ok) {
        setError(result.error);
        setConfirming(false);
        setProcessStatus(null);
        setStep("review");
        return;
      }
      setProcessId(result.processId);
      setConfirming(false);
      // Kick the run; poll handles progress. Never leave fetch rejections unhandled (Safari "Load failed").
      void fetch(`/api/orders/${props.orderId}/amendment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processId: result.processId }),
      }).catch(() => undefined);
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message === "Load failed" || /fetch|network|failed to fetch/i.test(e.message)
            ? "Connection interrupted while starting the amendment. Please try Confirm again."
            : e.message
          : "Amendment could not be started.";
      setError(message);
      setConfirming(false);
      setProcessStatus(null);
      setStep("review");
    }
  };

  if (!props.mayAct) {
    return null;
  }

  return (
    <>
      <button type="button" className="sod-action sod-action--ready sod-action--link oam-trigger" onClick={openEdit}>
        <span className="sod-action__ico" aria-hidden>
          <Pencil size={17} strokeWidth={2} />
        </span>
        <span className="sod-action__copy">
          <span className="sod-action__title">Edit Order</span>
          <span className="sod-action__sub">Amend fuel quantities or assigned driver.</span>
        </span>
        <span className="sod-action__go" aria-hidden>
          <ArrowRight size={15} strokeWidth={2.5} />
        </span>
      </button>

      {step !== "closed" && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={overlayRef}
              className="oam-overlay"
              role="presentation"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && step !== "processing") closeAll();
              }}
            >
              <div className="oam-overlay__dim" aria-hidden />
              <div
                ref={dialogRef}
                className={`oam-dialog${
                  step === "processing" || step === "success" || step === "failed"
                    ? " oam-dialog--flow"
                    : step === "review"
                      ? " oam-dialog--review"
                      : ""
                }`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="oam-title"
                onMouseDown={(e) => e.stopPropagation()}
              >
                {(step === "edit" || step === "review") && (
                  <>
                    <header className="oam-head">
                      <span className="oam-head__mark" aria-hidden>
                        {step === "edit" ? (
                          <Pencil size={18} strokeWidth={2.2} />
                        ) : (
                          <ClipboardCheck size={18} strokeWidth={2.2} />
                        )}
                      </span>
                      <div className="oam-head__titles">
                        <h2 id="oam-title">
                          {step === "edit"
                            ? `Edit Order – ${props.orderReference}`
                            : "Review & Confirm Order Amendment"}
                        </h2>
                        <p>
                          {step === "edit"
                            ? "Amend fuel quantities or change the assigned driver before booking"
                            : "Verify the changes, financial impact and payment requirement before confirming."}
                        </p>
                      </div>
                      <button type="button" className="oam-close" onClick={closeAll} aria-label="Close">
                        <X size={18} strokeWidth={2.4} />
                      </button>
                    </header>
                    <div className={`oam-meta${step === "review" ? " oam-meta--review" : ""}`}>
                      {step === "review" ? (
                        <div className="oam-meta__chip">
                          <span className="oam-meta__ico" aria-hidden>
                            <Hash size={14} strokeWidth={2.2} />
                          </span>
                          <span>
                            <em>Order Reference</em>
                            <strong>{props.orderReference}</strong>
                          </span>
                        </div>
                      ) : null}
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <Building2 size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Dealer</em>
                          <strong>{props.dealerName}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <MapPin size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Station</em>
                          <strong>{props.stationName}</strong>
                        </span>
                      </div>
                      {step === "edit" ? (
                        <div className="oam-meta__chip">
                          <span className="oam-meta__ico" aria-hidden>
                            <Calendar size={14} strokeWidth={2.2} />
                          </span>
                          <span>
                            <em>Order Date</em>
                            <strong>{props.orderDateLabel}</strong>
                          </span>
                        </div>
                      ) : null}
                      <span className={`oam-badge${step === "review" ? " oam-badge--status" : ""}`}>
                        {step === "review" ? (
                          <>
                            <em className="oam-badge__label">Current Status</em>
                            <strong className="oam-badge__value">{props.statusLabel}</strong>
                          </>
                        ) : (
                          props.statusLabel
                        )}
                      </span>
                    </div>
                  </>
                )}

                {step === "edit" && (
                  <div className={`oam-body${props.amendBlockedReason ? " oam-body--locked" : ""}`}>
                    {props.amendBlockedReason ? (
                      <div className="oam-lockout" role="alert">
                        <span className="oam-lockout__ico" aria-hidden>
                          <Lock size={15} strokeWidth={2.4} />
                        </span>
                        <div className="oam-lockout__body">
                          <strong>Editing locked</strong>
                          <p>{props.amendBlockedReason}</p>
                        </div>
                      </div>
                    ) : null}
                    <fieldset className="oam-fieldset" disabled={Boolean(props.amendBlockedReason)}>
                    {hasReceiptedFunds ? (
                      <section className="oam-paid-aware" aria-label="Payment-aware amendment">
                        <div className="oam-paid-aware__head">
                          <span className="oam-paid-aware__mark" aria-hidden>
                            <Coins size={15} strokeWidth={2.2} />
                          </span>
                          <div>
                            <strong>
                              {isPartiallyFunded
                                ? "Partial payment on this order"
                                : "Receipted funds on this order"}
                            </strong>
                            <p>
                              Receipted <strong>{formatKes(props.receiptedLabel ?? centsToAmount(receiptedCents))}</strong>
                              {isPartiallyFunded
                                ? ` of ${formatKes(props.originalTotal)} PFI. Fit stock to the amount paid, then trim further if needed — anything left becomes customer credit.`
                                : `. You can reduce quantities; surplus vs receipted funds becomes customer credit.`}
                            </p>
                          </div>
                        </div>
                        <div className="oam-paid-aware__actions">
                          <button
                            type="button"
                            className="oam-btn oam-btn--gold oam-btn--sm"
                            onClick={applyFitToPaid}
                            disabled={!fitPreview}
                          >
                            Fit quantities to amount paid
                          </button>
                          <p className="oam-paid-aware__cap-note">
                            Revised value is capped to receipted funds — anything left becomes customer credit.
                          </p>
                        </div>
                        {liveEstimate || fitPreview ? (
                          <dl className="oam-paid-aware__stats">
                            <div>
                              <dt>Current mix</dt>
                              <dd>
                                {(liveEstimate?.pms ?? fitPreview!.pms).toLocaleString()} L PMS ·{" "}
                                {(liveEstimate?.ago ?? fitPreview!.ago).toLocaleString()} L AGO
                              </dd>
                            </div>
                            <div>
                              <dt>Order value at current mix</dt>
                              <dd>{formatKes(liveEstimate?.total ?? fitPreview!.total)}</dd>
                            </div>
                            <div>
                              <dt>Credit if no further changes</dt>
                              <dd>
                                {formatKes(
                                  centsToAmount(liveEstimate?.surplusCents ?? fitPreview!.surplusCents)
                                )}
                              </dd>
                            </div>
                          </dl>
                        ) : null}
                        {exceedsReceipted ? (
                          <p className="oam-paid-aware__warn" role="alert">
                            Revised value is above receipted funds (
                            {formatKes(props.receiptedLabel ?? centsToAmount(receiptedCents))}). Reduce PMS or AGO so
                            the order stays at or below what was paid.
                          </p>
                        ) : null}
                      </section>
                    ) : null}
                    <div className="oam-compare">
                      <section className="oam-card oam-card--current">
                        <h3>Current Order (Original)</h3>
                        <dl className="oam-statlist">
                          <div>
                            <dt>PMS</dt>
                            <dd>{props.originalPms.toLocaleString()} L</dd>
                          </div>
                          <div>
                            <dt>AGO</dt>
                            <dd>{props.originalAgo.toLocaleString()} L</dd>
                          </div>
                          <div>
                            <dt>Total Quantity</dt>
                            <dd>{(props.originalPms + props.originalAgo).toLocaleString()} L</dd>
                          </div>
                          <div>
                            <dt>Order Value (PFI)</dt>
                            <dd className="oam-emph">{formatKes(props.originalTotal)}</dd>
                          </div>
                        </dl>
                      </section>
                      <section className="oam-card oam-card--revised">
                        <h3>Revised Order (Amendment)</h3>
                        <div className="oam-fields">
                          <label>
                            PMS Quantity (L) *
                            <input
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="0"
                              value={litresFieldDisplay(pms)}
                              readOnly={Boolean(props.amendBlockedReason)}
                              aria-invalid={exceedsReceipted}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                setPms(typedLitres(e.target.value));
                                setError(null);
                              }}
                            />
                          </label>
                          <label>
                            AGO Quantity (L) *
                            <input
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="0"
                              value={litresFieldDisplay(ago)}
                              readOnly={Boolean(props.amendBlockedReason)}
                              aria-invalid={exceedsReceipted}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                setAgo(typedLitres(e.target.value));
                                setError(null);
                              }}
                            />
                          </label>
                        </div>
                        <dl className="oam-statlist">
                          <div>
                            <dt>Total Quantity</dt>
                            <dd>{totalQty.toLocaleString()} L</dd>
                          </div>
                          <div>
                            <dt>Revised Order Value</dt>
                            <dd className={`oam-emph${exceedsReceipted ? " oam-emph--over" : ""}`}>
                              {displayRevisedTotal
                                ? formatKes(displayRevisedTotal)
                                : previewLoading
                                  ? "Calculating…"
                                  : "—"}
                            </dd>
                          </div>
                          {hasReceiptedFunds && displayRevisedTotal ? (
                            <div>
                              <dt>Projected credit (surplus)</dt>
                              <dd className={projectedSurplusCents > 0 ? "oam-emph oam-emph--credit" : undefined}>
                                {formatKes(centsToAmount(projectedSurplusCents))}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                        {exceedsReceipted ? (
                          <p className="oam-paid-aware__warn" role="alert">
                            Revised value is above receipted funds. Reduce PMS or AGO so the order stays at or below
                            what was paid.
                          </p>
                        ) : null}
                      </section>
                    </div>

                    <section className="oam-card oam-card--warehouse">
                      <h3>
                        <Warehouse size={16} strokeWidth={2.2} aria-hidden /> Loading Warehouse
                      </h3>
                      <label className="oam-field">
                        Source warehouse *
                        <select
                          value={warehouseKey}
                          disabled={Boolean(props.amendBlockedReason)}
                          onChange={(e) => setWarehouseKey(e.target.value)}
                        >
                          {props.warehouses.map((w) => (
                            <option key={w.key} value={w.key}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p className="oam-hint">
                        {warehouseChanged
                          ? `Changing from ${originalWarehouse?.name ?? "current terminal"} to ${selectedWarehouse?.name}. Booking and depot loading will use this warehouse.`
                          : "Orders load from this terminal. Change it when the mapped warehouse has no stock."}
                      </p>
                    </section>

                    <section className="oam-card oam-card--driver">
                      <h3>
                        <Truck size={16} strokeWidth={2.2} aria-hidden /> Driver Assignment
                      </h3>
                      <label className="oam-field">
                        Assigned Driver *
                        <select
                          value={driverId}
                          disabled={Boolean(props.amendBlockedReason)}
                          onChange={(e) => setDriverId(Number(e.target.value))}
                        >
                          {props.drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {driverRecordLabel(d)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {selectedDriver ? (
                        <div className="oam-driver-meta">
                          <div className="oam-readonly">
                            <span className="oam-readonly__label">Driver EPRA</span>
                            <span className="oam-readonly__value">{selectedDriver.driverEpra || "—"}</span>
                          </div>
                          <div className="oam-readonly">
                            <span className="oam-readonly__label">Truck Plate</span>
                            <span className="oam-readonly__value">{selectedDriver.truckPlate || "—"}</span>
                          </div>
                          <div className="oam-readonly">
                            <span className="oam-readonly__label">Capacity (L)</span>
                            <span className="oam-readonly__value">{selectedDriver.capacityLitres.toLocaleString()}</span>
                          </div>
                        </div>
                      ) : null}
                    </section>

                    <section className="oam-card oam-card--reason" id="oam-reason">
                      <label className="oam-field">
                        Reason for Amendment *
                        <textarea
                          ref={reasonRef}
                          value={reason}
                          maxLength={500}
                          rows={3}
                          readOnly={Boolean(props.amendBlockedReason)}
                          onChange={(e) => {
                            setReason(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Describe why this order is being amended…"
                          aria-invalid={Boolean(error && !reason.trim())}
                        />
                      </label>
                      <p className="oam-counter">{reason.length} / 500</p>
                    </section>
                    </fieldset>

                    {displayRevisedTotal && originalTotalCents > 0 ? (
                      <div className="oam-impact" role="status">
                        <span className="oam-impact__ico" aria-hidden>
                          <Info size={14} strokeWidth={2.4} />
                        </span>
                        <p>
                          <strong>Impact:</strong> Order value will{" "}
                          {(liveEstimate?.totalCents ?? toCents(preview?.revisedTotal) ?? 0) >= originalTotalCents
                            ? "increase"
                            : "decrease"}{" "}
                          by{" "}
                          <strong>
                            {formatKes(
                              centsToAmount(
                                Math.abs(
                                  (liveEstimate?.totalCents ?? toCents(preview?.revisedTotal) ?? 0) - originalTotalCents
                                )
                              )
                            )}
                          </strong>{" "}
                          (from {formatKes(props.originalTotal)} to {formatKes(displayRevisedTotal)}).
                        </p>
                      </div>
                    ) : null}

                    {error ? <p className="oam-error">{error}</p> : null}

                    <footer className="oam-foot">
                      <button type="button" className="oam-btn oam-btn--ghost" onClick={closeAll}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="oam-btn oam-btn--gold"
                        onClick={goReview}
                        disabled={
                          previewLoading ||
                          !preview ||
                          Boolean(props.amendBlockedReason) ||
                          exceedsReceipted
                        }
                      >
                        Review Amendment <ArrowRight size={16} strokeWidth={2.4} />
                      </button>
                    </footer>
                  </div>
                )}

                {step === "review" && preview && (
                  <div className="oam-body oam-body--review">
                    <div className="oam-review-grid oam-review-grid--2x2">
                      <section className="oam-card oam-card--review">
                        <header className="oam-card__head">
                          <span className="oam-card__mark" aria-hidden>
                            <History size={15} strokeWidth={2.2} />
                          </span>
                          <h3>Order Details Comparison</h3>
                        </header>
                        <div className="oam-table-wrap">
                          <table className="oam-table oam-table--compare">
                            <thead>
                              <tr>
                                <th>Item</th>
                                <th>
                                  Current Order
                                  <span className="oam-table__sub">(Original)</span>
                                </th>
                                <th>
                                  Revised Order
                                  <span className="oam-table__sub">(Amendment)</span>
                                </th>
                                <th>Change</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td>
                                  <span className="oam-row-label">
                                    <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                      <Fuel size={13} strokeWidth={2.2} />
                                    </span>
                                    PMS Quantity
                                  </span>
                                </td>
                                <td>{props.originalPms.toLocaleString()} L</td>
                                <td>
                                  <span className="oam-rev">{Math.floor(pms).toLocaleString()} L</span>
                                </td>
                                <td>
                                  {Math.floor(pms) - props.originalPms === 0 ? (
                                    <span className="oam-chg oam-chg--none">—</span>
                                  ) : (
                                    <span className="oam-chg">
                                      {Math.floor(pms) - props.originalPms > 0 ? "+" : ""}
                                      {(Math.floor(pms) - props.originalPms).toLocaleString()} L
                                    </span>
                                  )}
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="oam-row-label">
                                    <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                      <Fuel size={13} strokeWidth={2.2} />
                                    </span>
                                    AGO Quantity
                                  </span>
                                </td>
                                <td>{props.originalAgo.toLocaleString()} L</td>
                                <td>
                                  <span className="oam-rev">{Math.floor(ago).toLocaleString()} L</span>
                                </td>
                                <td>
                                  {Math.floor(ago) - props.originalAgo === 0 ? (
                                    <span className="oam-chg oam-chg--none">—</span>
                                  ) : (
                                    <span className="oam-chg">
                                      {Math.floor(ago) - props.originalAgo > 0 ? "+" : ""}
                                      {(Math.floor(ago) - props.originalAgo).toLocaleString()} L
                                    </span>
                                  )}
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="oam-row-label">
                                    <span className="oam-row-ico oam-row-ico--layers" aria-hidden>
                                      <Layers size={13} strokeWidth={2.2} />
                                    </span>
                                    Total Quantity
                                  </span>
                                </td>
                                <td>{(props.originalPms + props.originalAgo).toLocaleString()} L</td>
                                <td>
                                  <span className="oam-rev">{totalQty.toLocaleString()} L</span>
                                </td>
                                <td>
                                  {totalQty - (props.originalPms + props.originalAgo) === 0 ? (
                                    <span className="oam-chg oam-chg--none">—</span>
                                  ) : (
                                    <span className="oam-chg">
                                      {totalQty - (props.originalPms + props.originalAgo) > 0 ? "+" : ""}
                                      {(totalQty - (props.originalPms + props.originalAgo)).toLocaleString()} L
                                    </span>
                                  )}
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="oam-row-label">
                                    <span className="oam-row-ico oam-row-ico--warehouse" aria-hidden>
                                      <Warehouse size={13} strokeWidth={2.2} />
                                    </span>
                                    Loading Warehouse
                                  </span>
                                </td>
                                <td>{originalWarehouse?.name ?? "—"}</td>
                                <td>
                                  <span className="oam-rev">{selectedWarehouse?.name ?? "—"}</span>
                                </td>
                                <td>
                                  {warehouseChanged ? (
                                    <span className="oam-chg">Changed</span>
                                  ) : (
                                    <span className="oam-chg oam-chg--none">—</span>
                                  )}
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="oam-row-label">
                                    <span className="oam-row-ico oam-row-ico--coins" aria-hidden>
                                      <Coins size={13} strokeWidth={2.2} />
                                    </span>
                                    Order Value (PFI)
                                  </span>
                                </td>
                                <td>{formatKes(props.originalTotal)}</td>
                                <td>
                                  <span className="oam-rev">{formatKes(preview.revisedTotal)}</span>
                                </td>
                                <td>
                                  {preview.delta === 0 ? (
                                    <span className="oam-chg oam-chg--none">—</span>
                                  ) : (
                                    <span className="oam-chg">
                                      {preview.delta > 0 ? "+" : ""}
                                      {formatKes(preview.delta.toFixed(2))}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </section>

                      <section className="oam-card oam-card--review">
                        <header className="oam-card__head">
                          <span className="oam-card__mark" aria-hidden>
                            <Layers size={15} strokeWidth={2.2} />
                          </span>
                          <h3>Payment &amp; Credit Implications</h3>
                        </header>
                        <dl className="oam-finance">
                          <div>
                            <dt>Original Order Value</dt>
                            <dd>{formatKes(props.originalTotal)}</dd>
                          </div>
                          <div>
                            <dt>Increase in Order Value</dt>
                            <dd className={preview.delta === 0 ? undefined : "oam-finance__up"}>
                              {preview.delta === 0
                                ? formatKes("0.00")
                                : `${preview.delta > 0 ? "+" : ""}${formatKes(preview.delta.toFixed(2))}`}
                            </dd>
                          </div>
                          <div>
                            <dt>Receipted Payments</dt>
                            <dd>{formatKes(preview.settlement.receipted)}</dd>
                          </div>
                          <div>
                            <dt>Available Customer Credit (Odoo)</dt>
                            <dd>
                              {preview.settlement.externalCredit.status === "verified"
                                ? formatKes(preview.settlement.externalCredit.prepaymentAvailable)
                                : "Unable to verify"}
                            </dd>
                          </div>
                          <div className="oam-finance--blue">
                            <dt>Total Eligible Funds</dt>
                            <dd>
                              {formatKes(
                                preview.settlement.eligibleSettlement ?? preview.settlement.receipted
                              )}
                            </dd>
                          </div>
                          <div className="oam-finance--gold">
                            <dt>Revised Order Value</dt>
                            <dd>{formatKes(preview.revisedTotal)}</dd>
                          </div>
                          {projectedSurplusCents > 0 ? (
                            <div className="oam-finance--credit">
                              <dt>Surplus → customer credit</dt>
                              <dd>{formatKes(centsToAmount(projectedSurplusCents))}</dd>
                            </div>
                          ) : null}
                          <div className="oam-finance--gold">
                            <dt>Additional Amount Required</dt>
                            <dd>{formatKes(preview.settlement.outstanding)}</dd>
                          </div>
                        </dl>
                      </section>

                      <section className="oam-card oam-card--review">
                        <header className="oam-card__head">
                          <h3>Amendment Summary</h3>
                        </header>
                        <dl className="oam-summary-list">
                          <div>
                            <dt>Assigned Driver</dt>
                            <dd>{selectedDriver ? driverRecordLabel(selectedDriver) : "—"}</dd>
                          </div>
                          <div>
                            <dt>Loading Warehouse</dt>
                            <dd>
                              {warehouseChanged ? (
                                <>
                                  <span className="oam-summary-list__from">{originalWarehouse?.name ?? "—"}</span>
                                  <span className="oam-summary-list__arrow" aria-hidden>
                                    →
                                  </span>
                                  <span className="oam-summary-list__to">{selectedWarehouse?.name ?? "—"}</span>
                                </>
                              ) : (
                                selectedWarehouse?.name ?? "—"
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>Reason for Amendment</dt>
                            <dd>{reason.trim()}</dd>
                          </div>
                          <div>
                            <dt>Requested By</dt>
                            <dd>{props.actorLabel ?? "Staff"}</dd>
                          </div>
                          <div>
                            <dt>Date &amp; Time</dt>
                            <dd>
                              {new Date().toLocaleString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone: "Africa/Nairobi",
                              })}
                            </dd>
                          </div>
                        </dl>
                      </section>

                      <section className="oam-card oam-card--review oam-card--eligibility">
                        <header className="oam-card__head">
                          <h3>Booking Eligibility</h3>
                        </header>
                        <div
                          className={`oam-eligibility ${
                            preview.settlement.financiallyEligibleForBooking ? "is-ok" : "is-no"
                          }`}
                        >
                          <span className="oam-eligibility__mark" aria-hidden>
                            {preview.settlement.financiallyEligibleForBooking ? (
                              <CheckCircle2 size={16} strokeWidth={2.4} />
                            ) : (
                              <X size={16} strokeWidth={2.6} />
                            )}
                          </span>
                          <div className="oam-eligibility__copy">
                            {preview.settlement.financiallyEligibleForBooking ? (
                              <>
                                <strong>Eligible for Booking</strong>
                                <p>Quotation approval and operational checks are still required before booking.</p>
                              </>
                            ) : (
                              <>
                                <strong>Not Eligible for Booking</strong>
                                <p>
                                  The revised order value ({formatKes(preview.revisedTotal)}) is not yet fully covered by
                                  receipted payments and available customer credit.
                                </p>
                              </>
                            )}
                          </div>
                        </div>
                      </section>
                    </div>

                    <div className="oam-confirm-note" role="note">
                      <span className="oam-confirm-note__ico" aria-hidden>
                        <Info size={14} strokeWidth={2.4} />
                      </span>
                      <p>
                        By confirming, the system will update the Odoo quotation and PFI, apply the revised order value
                        and update the order accordingly.
                      </p>
                    </div>
                    {error ? <p className="oam-error">{error}</p> : null}
                    <footer className="oam-foot oam-foot--review">
                      <button type="button" className="oam-btn oam-btn--ghost" onClick={() => setStep("edit")}>
                        Back
                      </button>
                      <button
                        type="button"
                        className="oam-btn oam-btn--gold oam-btn--confirm"
                        onClick={() => void confirm()}
                        disabled={confirming}
                      >
                        {confirming ? (
                          <>
                            <Loader2 size={17} strokeWidth={2.4} className="oam-spin" /> Starting…
                          </>
                        ) : (
                          <>
                            <Check size={17} strokeWidth={2.6} /> Confirm Amendment
                          </>
                        )}
                      </button>
                    </footer>
                  </div>
                )}

                {step === "processing" && (
                  <div className="oam-flow">
                    <header className="oam-head oam-head--flow">
                      <span className="oam-head__mark" aria-hidden>
                        <Settings2 size={18} strokeWidth={2.2} />
                      </span>
                      <div className="oam-head__titles">
                        <h2 id="oam-title">Processing Order Amendment</h2>
                        <p>Updating quotation, PFI, payments and booking eligibility. Please wait…</p>
                      </div>
                    </header>
                    <div className="oam-meta oam-meta--review">
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <Hash size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Order Reference</em>
                          <strong>{props.orderReference}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <Users size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Dealer</em>
                          <strong>{props.dealerName}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <MapPin size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Station</em>
                          <strong>{props.stationName}</strong>
                        </span>
                      </div>
                      <span className="oam-badge oam-badge--status">
                        <em className="oam-badge__label">Amendment Type</em>
                        <strong className="oam-badge__value">Order Update</strong>
                      </span>
                    </div>
                    <div className="oam-body oam-body--flow">
                      <div className="oam-flow-grid">
                        <section className="oam-card oam-card--review">
                          <header className="oam-card__head">
                            <span className="oam-card__mark" aria-hidden>
                              <Layers size={15} strokeWidth={2.2} />
                            </span>
                            <h3>Processing Steps</h3>
                          </header>
                          <ul className="oam-stages oam-stages--rich">
                            {STAGE_ORDER.map((key) => {
                              const st = stageStatus(key);
                              const detail = processStatus?.stageJson?.[key]?.detail;
                              const label =
                                st === "skipped"
                                  ? detail || "Skipped"
                                  : st === "completed"
                                    ? "Completed"
                                    : st === "running"
                                      ? confirming && !processId
                                        ? "Starting"
                                        : "In Progress"
                                      : st === "failed"
                                        ? "Failed"
                                        : "Pending";
                              return (
                                <li key={key} className={`oam-stage oam-stage--${st}`}>
                                  <span className="oam-stage__mark" aria-hidden>
                                    {st === "completed" || st === "skipped" ? (
                                      <Check size={14} strokeWidth={2.6} />
                                    ) : st === "running" ? (
                                      <Loader2 size={14} className="oam-spin" strokeWidth={2.4} />
                                    ) : st === "failed" ? (
                                      <X size={14} strokeWidth={2.6} />
                                    ) : null}
                                  </span>
                                  <div className="oam-stage__copy">
                                    <div className="oam-stage__top">
                                      <strong>{STAGE_LABELS[key]}</strong>
                                      <span className={`oam-stage__pill oam-stage__pill--${st}`}>{label}</span>
                                    </div>
                                    <em>{STAGE_DETAILS[key]}</em>
                                    {detail && (st === "completed" || st === "skipped") ? (
                                      <span className="oam-stage__detail">{detail}</span>
                                    ) : null}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </section>

                        <div className="oam-flow-side">
                          <section className="oam-card oam-card--review">
                            <header className="oam-card__head">
                              <span className="oam-card__mark" aria-hidden>
                                <History size={15} strokeWidth={2.2} />
                              </span>
                              <h3>Amendment Summary</h3>
                            </header>
                            <div className="oam-table-wrap">
                              <table className="oam-table oam-table--compare">
                                <thead>
                                  <tr>
                                    <th>Item</th>
                                    <th>Original</th>
                                    <th>Revised</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <td>
                                      <span className="oam-row-label">
                                        <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                          <Fuel size={13} strokeWidth={2.2} />
                                        </span>
                                        PMS Quantity
                                      </span>
                                    </td>
                                    <td>{props.originalPms.toLocaleString()} L</td>
                                    <td>
                                      <span className="oam-rev">{Math.floor(pms).toLocaleString()} L</span>
                                    </td>
                                  </tr>
                                  <tr>
                                    <td>
                                      <span className="oam-row-label">
                                        <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                          <Fuel size={13} strokeWidth={2.2} />
                                        </span>
                                        AGO Quantity
                                      </span>
                                    </td>
                                    <td>{props.originalAgo.toLocaleString()} L</td>
                                    <td>
                                      <span className="oam-rev">{Math.floor(ago).toLocaleString()} L</span>
                                    </td>
                                  </tr>
                                  <tr>
                                    <td>
                                      <span className="oam-row-label">
                                        <span className="oam-row-ico oam-row-ico--layers" aria-hidden>
                                          <Layers size={13} strokeWidth={2.2} />
                                        </span>
                                        Total Quantity
                                      </span>
                                    </td>
                                    <td>{(props.originalPms + props.originalAgo).toLocaleString()} L</td>
                                    <td>
                                      <span className="oam-rev">{totalQty.toLocaleString()} L</span>
                                    </td>
                                  </tr>
                                  <tr>
                                    <td>
                                      <span className="oam-row-label">
                                        <span className="oam-row-ico oam-row-ico--coins" aria-hidden>
                                          <Coins size={13} strokeWidth={2.2} />
                                        </span>
                                        Order Value (PFI)
                                      </span>
                                    </td>
                                    <td>{formatKes(props.originalTotal)}</td>
                                    <td>
                                      <span className="oam-rev">
                                        {formatKes(preview?.revisedTotal ?? props.originalTotal)}
                                      </span>
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          </section>

                          <section className="oam-card oam-card--review">
                            <header className="oam-card__head">
                              <span className="oam-card__mark" aria-hidden>
                                <Coins size={15} strokeWidth={2.2} />
                              </span>
                              <h3>Funding Position (Revised)</h3>
                            </header>
                            <dl className="oam-finance">
                              <div>
                                <dt>Receipted Payments</dt>
                                <dd>{formatKes(preview?.settlement.receipted ?? "0.00")}</dd>
                              </div>
                              <div>
                                <dt>Available Customer Credit</dt>
                                <dd>
                                  {preview?.settlement.externalCredit.status === "verified"
                                    ? formatKes(preview.settlement.externalCredit.prepaymentAvailable)
                                    : "—"}
                                </dd>
                              </div>
                              <div className="oam-finance--blue">
                                <dt>Total Eligible Funds</dt>
                                <dd>
                                  {formatKes(
                                    preview?.settlement.eligibleSettlement ??
                                      preview?.settlement.receipted ??
                                      "0.00"
                                  )}
                                </dd>
                              </div>
                              <div className="oam-finance--gold">
                                <dt>Additional Amount Required</dt>
                                <dd>{formatKes(preview?.settlement.outstanding ?? "0.00")}</dd>
                              </div>
                            </dl>
                          </section>
                        </div>
                      </div>

                      <div className="oam-progress">
                        <div className="oam-progress__top">
                          <span className="oam-progress__label">
                            <Loader2 size={14} className="oam-spin" strokeWidth={2.4} aria-hidden />
                            {confirming && !processId ? "Starting amendment…" : "Processing amendment…"}
                          </span>
                          <strong>{progressPct}%</strong>
                        </div>
                        <div className="oam-progress__track" aria-hidden>
                          <div className="oam-progress__fill" style={{ width: `${Math.max(progressPct, 4)}%` }} />
                        </div>
                      </div>

                      <div className="oam-confirm-note" role="note">
                        <span className="oam-confirm-note__ico" aria-hidden>
                          <Info size={14} strokeWidth={2.4} />
                        </span>
                        <p>This may take a few moments. Please do not close this window.</p>
                      </div>
                    </div>
                  </div>
                )}

                {step === "success" && processStatus?.result && (
                  <div className="oam-flow">
                    <header className="oam-head oam-head--success">
                      <button type="button" className="oam-close" onClick={closeAll} aria-label="Close">
                        <X size={18} strokeWidth={2.4} />
                      </button>
                      <div className="oam-success-hero">
                        <span className="oam-success-hero__mark" aria-hidden>
                          <Check size={28} strokeWidth={2.8} />
                        </span>
                        <h2 id="oam-title">Order Amended Successfully</h2>
                        <p>
                          The order has been updated, the quotation and PFI have been revised, and the order has been
                          processed successfully.
                        </p>
                      </div>
                    </header>
                    <div className="oam-meta oam-meta--review">
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <ClipboardCheck size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Order Reference</em>
                          <strong>{props.orderReference}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <Users size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Dealer</em>
                          <strong>{props.dealerName}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <MapPin size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Station</em>
                          <strong>{props.stationName}</strong>
                        </span>
                      </div>
                      <div className="oam-meta__chip">
                        <span className="oam-meta__ico" aria-hidden>
                          <Calendar size={14} strokeWidth={2.2} />
                        </span>
                        <span>
                          <em>Amended On</em>
                          <strong>
                            {new Date().toLocaleString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Africa/Nairobi",
                            })}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <div className="oam-body oam-body--flow">
                      <div className="oam-flow-grid">
                        <section className="oam-card oam-card--review">
                          <header className="oam-card__head">
                            <span className="oam-card__mark" aria-hidden>
                              <History size={15} strokeWidth={2.2} />
                            </span>
                            <h3>Amendment Summary</h3>
                          </header>
                          <div className="oam-table-wrap">
                            <table className="oam-table oam-table--compare">
                              <thead>
                                <tr>
                                  <th>Item</th>
                                  <th>Original Order</th>
                                  <th>Revised Order</th>
                                  <th>Change</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>
                                    <span className="oam-row-label">
                                      <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                        <Fuel size={13} strokeWidth={2.2} />
                                      </span>
                                      PMS Quantity
                                    </span>
                                  </td>
                                  <td>{props.originalPms.toLocaleString()} L</td>
                                  <td>
                                    <span className="oam-rev">{Math.floor(pms).toLocaleString()} L</span>
                                  </td>
                                  <td>
                                    {Math.floor(pms) - props.originalPms === 0 ? (
                                      <span className="oam-chg oam-chg--none">—</span>
                                    ) : (
                                      <span className="oam-chg">
                                        {Math.floor(pms) - props.originalPms > 0 ? "+" : ""}
                                        {(Math.floor(pms) - props.originalPms).toLocaleString()} L
                                      </span>
                                    )}
                                  </td>
                                </tr>
                                <tr>
                                  <td>
                                    <span className="oam-row-label">
                                      <span className="oam-row-ico oam-row-ico--fuel" aria-hidden>
                                        <Fuel size={13} strokeWidth={2.2} />
                                      </span>
                                      AGO Quantity
                                    </span>
                                  </td>
                                  <td>{props.originalAgo.toLocaleString()} L</td>
                                  <td>
                                    <span className="oam-rev">{Math.floor(ago).toLocaleString()} L</span>
                                  </td>
                                  <td>
                                    {Math.floor(ago) - props.originalAgo === 0 ? (
                                      <span className="oam-chg oam-chg--none">—</span>
                                    ) : (
                                      <span className="oam-chg">
                                        {Math.floor(ago) - props.originalAgo > 0 ? "+" : ""}
                                        {(Math.floor(ago) - props.originalAgo).toLocaleString()} L
                                      </span>
                                    )}
                                  </td>
                                </tr>
                                <tr>
                                  <td>
                                    <span className="oam-row-label">
                                      <span className="oam-row-ico oam-row-ico--layers" aria-hidden>
                                        <Layers size={13} strokeWidth={2.2} />
                                      </span>
                                      Total Quantity
                                    </span>
                                  </td>
                                  <td>{(props.originalPms + props.originalAgo).toLocaleString()} L</td>
                                  <td>
                                    <span className="oam-rev">{totalQty.toLocaleString()} L</span>
                                  </td>
                                  <td>
                                    {totalQty - (props.originalPms + props.originalAgo) === 0 ? (
                                      <span className="oam-chg oam-chg--none">—</span>
                                    ) : (
                                      <span className="oam-chg">
                                        {totalQty - (props.originalPms + props.originalAgo) > 0 ? "+" : ""}
                                        {(totalQty - (props.originalPms + props.originalAgo)).toLocaleString()} L
                                      </span>
                                    )}
                                  </td>
                                </tr>
                                <tr className="oam-table__hilite">
                                  <td>
                                    <span className="oam-row-label">
                                      <span className="oam-row-ico oam-row-ico--coins" aria-hidden>
                                        <Coins size={13} strokeWidth={2.2} />
                                      </span>
                                      Order Value (PFI)
                                    </span>
                                  </td>
                                  <td>{formatKes(props.originalTotal)}</td>
                                  <td>
                                    <span className="oam-rev">{formatKes(processStatus.result.revisedTotal)}</span>
                                  </td>
                                  <td>
                                    {(() => {
                                      const delta =
                                        Number(processStatus.result.revisedTotal) - Number(props.originalTotal || 0);
                                      if (!Number.isFinite(delta) || delta === 0) {
                                        return <span className="oam-chg oam-chg--none">—</span>;
                                      }
                                      return (
                                        <span className="oam-chg">
                                          {delta > 0 ? "+" : ""}
                                          {formatKes(delta.toFixed(2))}
                                        </span>
                                      );
                                    })()}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </section>

                        <section className="oam-card oam-card--review">
                          <header className="oam-card__head">
                            <span className="oam-card__mark" aria-hidden>
                              <Coins size={15} strokeWidth={2.2} />
                            </span>
                            <h3>Payment &amp; Credit Position</h3>
                          </header>
                          <dl className="oam-finance">
                            <div>
                              <dt>Revised Order Value</dt>
                              <dd>{formatKes(processStatus.result.revisedTotal)}</dd>
                            </div>
                            <div>
                              <dt>Receipted Payments (to date)</dt>
                              <dd>{formatKes(processStatus.result.settlement.receipted)}</dd>
                            </div>
                            <div>
                              <dt>Available Customer Credit (Odoo)</dt>
                              <dd>
                                {processStatus.result.settlement.externalCredit.status === "verified"
                                  ? formatKes(processStatus.result.settlement.externalCredit.prepaymentAvailable)
                                  : "Unable to verify"}
                              </dd>
                            </div>
                            <div className="oam-finance--blue">
                              <dt>Total Eligible Funds</dt>
                              <dd>
                                {formatKes(
                                  processStatus.result.settlement.eligibleSettlement ??
                                    processStatus.result.settlement.receipted
                                )}
                              </dd>
                            </div>
                            <div className="oam-finance--gold">
                              <dt>Funding Shortfall</dt>
                              <dd>{formatKes(processStatus.result.settlement.outstanding)}</dd>
                            </div>
                          </dl>
                        </section>
                      </div>

                      <div className="oam-flow-grid">
                        <section className="oam-card oam-card--review">
                          <header className="oam-card__head">
                            <span className="oam-card__mark" aria-hidden>
                              <ClipboardCheck size={15} strokeWidth={2.2} />
                            </span>
                            <h3>Documents Updated</h3>
                          </header>
                          <ul className="oam-docs">
                            <li>
                              <span className="oam-docs__mark" aria-hidden>
                                <Check size={12} strokeWidth={2.8} />
                              </span>
                              <span className="oam-docs__label">Odoo Quotation</span>
                              <span className="oam-docs__pill">
                                {processStatus.result.odooQuotationNumber ?? "—"} (Updated)
                                <ExternalLink size={12} strokeWidth={2.2} aria-hidden />
                              </span>
                            </li>
                            <li>
                              <span className="oam-docs__mark" aria-hidden>
                                <Check size={12} strokeWidth={2.8} />
                              </span>
                              <span className="oam-docs__label">Pro Forma Invoice (PFI)</span>
                              <span className="oam-docs__pill">
                                {processStatus.result.pfiNumber ?? "—"}
                                {processStatus.result.pfiRevision
                                  ? ` (v${processStatus.result.pfiRevision})`
                                  : ""}
                                <ExternalLink size={12} strokeWidth={2.2} aria-hidden />
                              </span>
                            </li>
                          </ul>
                        </section>

                        <section className="oam-card oam-card--review">
                          <header className="oam-card__head">
                            <span className="oam-card__mark" aria-hidden>
                              <Clock3 size={15} strokeWidth={2.2} />
                            </span>
                            <h3>Next Status</h3>
                          </header>
                          <div className="oam-next-box">
                            <span className="oam-next-box__ico" aria-hidden>
                              <Hourglass size={16} strokeWidth={2.2} />
                            </span>
                            <div>
                              {processStatus.result.bookingOutcome === "booked" ? (
                                <>
                                  <strong>Booked</strong>
                                  <p>Order booked successfully after the amendment.</p>
                                </>
                              ) : processStatus.result.bookingOutcome === "awaiting_quotation_approval" ? (
                                <>
                                  <strong>Awaiting quotation approval</strong>
                                  <p>Fully funded — quotation approval is still required before booking.</p>
                                </>
                              ) : processStatus.result.bookingOutcome === "skipped_insufficient_funds" ? (
                                <>
                                  <strong>Awaiting payment</strong>
                                  <p>
                                    The order is not yet fully funded. The dealer will be notified of the revised PFI and
                                    outstanding amount.
                                  </p>
                                </>
                              ) : (
                                <>
                                  <strong>Amendment complete</strong>
                                  <p>The order record has been updated successfully.</p>
                                </>
                              )}
                            </div>
                          </div>
                        </section>
                      </div>

                      <div className="oam-confirm-note" role="note">
                        <span className="oam-confirm-note__ico" aria-hidden>
                          <Info size={14} strokeWidth={2.4} />
                        </span>
                        <p>All internal users and the dealer have been notified of this amendment automatically.</p>
                      </div>

                      <footer className="oam-foot oam-foot--review">
                        <button type="button" className="oam-btn oam-btn--ghost" onClick={closeAll}>
                          View Order
                        </button>
                        <button type="button" className="oam-btn oam-btn--gold oam-btn--confirm" onClick={closeAll}>
                          <Check size={16} strokeWidth={2.4} /> Close
                        </button>
                      </footer>
                    </div>
                  </div>
                )}

                {step === "failed" && (
                  <div className="oam-flow">
                    <header className="oam-head oam-head--flow">
                      <span className="oam-head__mark" aria-hidden>
                        <AlertTriangle size={18} strokeWidth={2.2} />
                      </span>
                      <div className="oam-head__titles">
                        <h2 id="oam-title">Amendment Could Not Complete</h2>
                        <p>The amendment process stopped before finishing. Review the error and try again.</p>
                      </div>
                      <button type="button" className="oam-close" onClick={closeAll} aria-label="Close">
                        <X size={18} strokeWidth={2.4} />
                      </button>
                    </header>
                    <div className="oam-body oam-body--flow">
                      <p className="oam-error">{processStatus?.lastError || error || "Unknown error"}</p>
                      <footer className="oam-foot">
                        <button type="button" className="oam-btn oam-btn--gold" onClick={closeAll}>
                          Close
                        </button>
                      </footer>
                    </div>
                  </div>
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
