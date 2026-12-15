"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CloudUpload,
  Eye,
  FileText,
  Info,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Settings,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import {
  ackKpcDeliverySuccessAction,
  saveKpcDeliveryDraftAction,
  submitKpcDeliveryAction,
} from "@/lib/orders/actions";
import { formatLitres } from "@/lib/retail/staff-home";

const SUBMIT_STAGE_LABELS: Record<string, string> = {
  QUEUED: "Queued — starting…",
  UPDATE_ODOO: "Updating delivery in Odoo…",
  HOD_APPROVAL: "Approving (Sales HOD)…",
  VALIDATE: "Validating delivery…",
  INVOICE_ETIMS: "Generating invoice & sending to KRA eTIMS…",
  PUBLISH: "Distributing documents…",
  DONE: "Submitted successfully",
  FAILED: "Submission failed — retry",
};

function submitButtonLabel(stage: string | null | undefined, fallback: string) {
  if (!stage) return fallback;
  return SUBMIT_STAGE_LABELS[stage] ?? fallback;
}

type LiveProcessStatus = {
  id: string;
  status: string;
  stage: string;
  lastError: string | null;
  completedAt: string | null;
  successAckedAt: string | null;
  etimsInvoiceNumber: string | null;
};

type Line = { product: "PMS" | "AGO"; orderedLitres: number; volAt20: string };

type ProcessInfo = {
  id: string;
  status: string;
  stage: string;
  stageJson: string;
  lastError: string | null;
  completedAt: string | null;
  successAckedAt: string | null;
  submissionJson: string;
} | null;

type DraftInfo = {
  linesJson: string;
  bolFileName: string | null;
  bolByteSize: number | null;
  bolStoragePath: string | null;
} | null;

type Props = {
  orderId: string;
  orderReference: string;
  dealerName: string;
  stationName: string;
  depotName: string;
  products: Array<{ product: "PMS" | "AGO"; orderedLitres: number }>;
  driverName: string | null;
  truckPlate: string | null;
  draft: DraftInfo;
  process: ProcessInfo;
  hasEtims: boolean;
  orderStatus: string;
};

function parseStageJson(raw: string): Record<string, { at?: string }> {
  try {
    return JSON.parse(raw) as Record<string, { at?: string }>;
  } catch {
    return {};
  }
}

function when(iso?: string | null) {
  if (!iso) return null;
  // Format date + time separately so Node/browser ICU cannot disagree on "at" vs ",".
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Nairobi",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Nairobi",
  }).format(d);
  return `${date}, ${time}`;
}

export function KpcDeliveryPanel(props: Props) {
  const router = useRouter();
  const initialLines: Line[] = useMemo(() => {
    if (props.draft?.linesJson) {
      try {
        const parsed = JSON.parse(props.draft.linesJson) as Line[];
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch {
        /* fall through */
      }
    }
    return props.products.map((p) => ({
      product: p.product,
      orderedLitres: p.orderedLitres,
      volAt20: "",
    }));
  }, [props.draft, props.products]);

  const [lines, setLines] = useState(initialLines);
  const [bolName, setBolName] = useState(props.draft?.bolFileName ?? "");
  const [bolSize, setBolSize] = useState(props.draft?.bolByteSize ?? 0);
  const [bolFile, setBolFile] = useState<File | null>(null);
  const [bolStored, setBolStored] = useState(Boolean(props.draft?.bolStoragePath));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submitStarted, setSubmitStarted] = useState(false);
  const [successDismissed, setSuccessDismissed] = useState(false);
  const [liveProcess, setLiveProcess] = useState<LiveProcessStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const processStatus = liveProcess?.status ?? props.process?.status ?? null;
  const processStage = liveProcess?.stage ?? props.process?.stage ?? null;
  const processDone = processStatus === "COMPLETED";
  const showSuccess =
    !successDismissed &&
    processDone &&
    !(liveProcess?.successAckedAt ?? props.process?.successAckedAt) &&
    (props.orderStatus === "LOADING" || props.hasEtims || Boolean(liveProcess?.etimsInvoiceNumber));
  const readOnly = processDone || props.hasEtims || props.orderStatus === "LOADING";
  const processing = processStatus === "QUEUED" || processStatus === "RUNNING";
  const failed = processStatus === "FAILED";
  const stages = parseStageJson(props.process?.stageJson ?? "{}");
  const submitBusy =
    !processDone && (pending || processing || (submitStarted && !failed));
  const liveStage =
    processDone
      ? "DONE"
      : submitBusy
        ? processStage && processStage !== "FAILED"
          ? processStage
          : pending || submitStarted
            ? "QUEUED"
            : null
        : null;
  const confirmLabel = processDone
    ? "Submitted successfully"
    : submitBusy
      ? submitButtonLabel(liveStage, "Queued — starting…")
      : failed
        ? "Retry submission"
        : "Confirm & Submit Delivery";

  useEffect(() => {
    if (!submitBusy && !processing) return;
    let cancelled = false;
    let lastStageAt = Date.now();
    let lastStage = processStage;
    const tick = async () => {
      try {
        const res = await fetch(`/api/orders/${props.orderId}/delivery-process`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { process: LiveProcessStatus | null };
        if (cancelled) return;
        if (data.process) {
          if (data.process.stage !== lastStage) {
            lastStage = data.process.stage;
            lastStageAt = Date.now();
          }
          setLiveProcess(data.process);
          // If the in-request worker died, POST awaits a full resume (maxDuration 300).
          if (
            (data.process.status === "QUEUED" || data.process.status === "RUNNING") &&
            Date.now() - lastStageAt > 50_000
          ) {
            lastStageAt = Date.now();
            void fetch(`/api/orders/${props.orderId}/delivery-process`, {
              method: "POST",
              credentials: "same-origin",
            });
          }
        }
        if (data.process?.status === "COMPLETED" || data.process?.status === "FAILED") {
          router.refresh();
        }
      } catch {
        /* keep last known stage */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 750);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [submitBusy, processing, props.orderId, router, processStage]);

  useEffect(() => {
    if (processDone || showSuccess) {
      setSubmitStarted(false);
      setReviewOpen(false);
      setError(null);
      return;
    }
    if (processing || (submitStarted && !failed)) setReviewOpen(true);
  }, [processDone, showSuccess, processing, submitStarted, failed]);

  useEffect(() => {
    if (failed) {
      setSubmitStarted(false);
      if (liveProcess?.lastError) setError(liveProcess.lastError);
    }
  }, [failed, liveProcess?.lastError]);

  const totalOrdered = lines.reduce((s, l) => s + l.orderedLitres, 0);
  const totalVol = lines.reduce((s, l) => s + (Number(String(l.volAt20).replace(/,/g, "")) || 0), 0);

  function setVol(product: string, value: string) {
    setLines((prev) => prev.map((l) => (l.product === product ? { ...l, volAt20: value } : l)));
  }

  function buildForm(extra?: Record<string, string>, file?: File | null) {
    const fd = new FormData();
    fd.set("orderId", props.orderId);
    fd.set("linesJson", JSON.stringify(lines));
    if (extra) for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    if (file) fd.set("bol", file);
    return fd;
  }

  function saveDraft() {
    setError(null);
    startTransition(async () => {
      try {
        await saveKpcDeliveryDraftAction(buildForm({}, bolFile));
        if (bolFile) {
          setBolName(bolFile.name);
          setBolSize(bolFile.size);
          setBolFile(null);
          setBolStored(true);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save draft.");
      }
    });
  }

  function removeBol() {
    if (readOnly || pending || processing) return;
    setError(null);
    const needsServerClear = bolStored;
    setBolFile(null);
    setBolName("");
    setBolSize(0);
    setBolStored(false);
    if (!needsServerClear) return;
    startTransition(async () => {
      try {
        await saveKpcDeliveryDraftAction(buildForm({ clearBol: "1" }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not remove Bill of Lading.");
      }
    });
  }

  function openReview() {
    setError(null);
    for (const line of lines) {
      const vol = Number(String(line.volAt20).replace(/,/g, "").trim());
      if (!(vol > 0)) {
        setError(`Enter Vol @20 for ${line.product}.`);
        return;
      }
    }
    // Bill of Lading is optional — Vol @20 alone is enough to confirm delivery.
    setReviewOpen(true);
  }

  function confirmSubmit() {
    if (processDone || showSuccess) {
      setReviewOpen(false);
      return;
    }
    setError(null);
    setSubmitStarted(true);
    startTransition(async () => {
      try {
        if (bolFile) {
          await saveKpcDeliveryDraftAction(buildForm({}, bolFile));
          setBolStored(true);
        }
        await submitKpcDeliveryAction(buildForm());
        router.refresh();
      } catch (e) {
        const message = e instanceof Error ? e.message : "Submission failed.";
        setSubmitStarted(false);
        // Order may have finished in the background while the review modal was still open.
        if (/not awaiting KPC|already invoiced/i.test(message)) {
          setError(null);
          router.refresh();
          return;
        }
        setError(message);
      }
    });
  }

  function closeReview() {
    if (submitBusy) return;
    setReviewOpen(false);
  }

  function ackSuccess() {
    // Close immediately; persist ack in the background so the button does not wait on
    // requireDepot + DB write + revalidatePath before the modal disappears.
    setSuccessDismissed(true);
    const fd = new FormData();
    fd.set("orderId", props.orderId);
    void ackKpcDeliverySuccessAction(fd).catch(() => undefined);
  }

  const activityItems = [
    {
      key: "booked",
      label: "Order booked & documents distributed",
      state: "done" as const,
      at: stages.QUEUED?.at ?? null,
    },
    {
      key: "await",
      label: processing || processDone || failed ? "Delivery details submitted" : "Awaiting KPC delivery details",
      state: processDone || processing ? ("done" as const) : failed ? ("failed" as const) : ("active" as const),
      at: props.process?.completedAt ?? stages.UPDATE_ODOO?.at ?? null,
    },
    {
      key: "hod",
      label: "Sales HOD approval",
      state: stages.HOD_APPROVAL || stages.VALIDATE || processDone ? ("done" as const) : processing ? ("active" as const) : ("pending" as const),
      at: stages.HOD_APPROVAL?.at ?? null,
    },
    {
      key: "sa",
      label: "Stock Accountant validation",
      state: stages.VALIDATE || stages.INVOICE_ETIMS || processDone ? ("done" as const) : stages.HOD_APPROVAL ? ("active" as const) : ("pending" as const),
      at: stages.VALIDATE?.at ?? null,
    },
    {
      key: "etims",
      label: "Invoice generation & KRA eTIMS",
      state: processDone ? ("done" as const) : stages.INVOICE_ETIMS || stages.PUBLISH ? ("active" as const) : ("pending" as const),
      at: stages.INVOICE_ETIMS?.at ?? stages.DONE?.at ?? null,
    },
  ];

  return (
    <>
      <div className="dp-order__kpc-grid">
        <section className="dp-order__card dp-order__kpc">
          <div className="dp-order__card-head">
            <span className="dp-order__card-icon" aria-hidden>
              <Truck size={18} />
            </span>
            <div>
              <h2>KPC Delivery Details</h2>
              <p>
                {readOnly
                  ? "Submitted Vol @20 quantities" + (bolName ? " and Bill of Lading from KPC." : ".")
                  : "Enter the actual delivery volumes (Vol @20). Bill of Lading is optional."}
              </p>
            </div>
            <span className={`dp-order__pill ${readOnly ? "dp-order__pill--ok" : "dp-order__pill--wait"}`}>
              {readOnly ? "Submitted & Approved" : processing ? "Processing…" : failed ? "Needs attention" : "Awaiting submission"}
            </span>
          </div>

          <div className="dp-order__kpc-body">
            <div className="dp-order__kpc-table-wrap">
              <table className="dp-order__kpc-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Ordered Quantity</th>
                    <th>Vol @20 (L){readOnly ? "" : " *"}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr key={line.product}>
                      <td>
                        <span className={`dp-order__fuel dp-order__fuel--${line.product.toLowerCase()}`}>
                          {line.product}
                        </span>
                      </td>
                      <td>{formatLitres(line.orderedLitres)}</td>
                      <td>
                        {readOnly ? (
                          <strong>
                            {Number(line.volAt20).toLocaleString("en-US", {
                              minimumFractionDigits: 3,
                              maximumFractionDigits: 3,
                            })}{" "}
                            L
                          </strong>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.001"
                            inputMode="decimal"
                            value={line.volAt20}
                            onChange={(e) => setVol(line.product, e.target.value)}
                            disabled={pending || processing}
                            aria-label={`Vol at 20 for ${line.product}`}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="dp-order__kpc-total">
                    <td>Total</td>
                    <td>{formatLitres(totalOrdered)}</td>
                    <td>
                      <strong>
                        {totalVol
                          ? `${totalVol.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} L`
                          : "—"}
                      </strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div
              className={`dp-order__bol ${readOnly || bolName ? "dp-order__bol--ready" : "dp-order__bol--empty"}`}
            >
              <div className="dp-order__bol-title">
                Bill of Lading (KPC){readOnly ? "" : " · optional"}
              </div>
              {readOnly || bolName ? (
                <>
                  <div className="dp-order__bol-file-main">
                    <span className="dp-order__bol-file-ico" aria-hidden>
                      <FileText size={18} strokeWidth={2.2} />
                    </span>
                    <div className="dp-order__bol-file-copy">
                      <div className="dp-order__bol-name" title={bolName || "Bill of Lading"}>
                        {bolName || "No Bill of Lading uploaded"}
                      </div>
                      <div className="dp-order__bol-meta">
                        {bolName ? (
                          <>
                            <span className="dp-order__bol-ready">Ready</span>
                            {bolSize ? <span>{(bolSize / (1024 * 1024)).toFixed(1)} MB</span> : null}
                          </>
                        ) : (
                          <span>Optional — not required to confirm delivery</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="dp-order__bol-actions">
                    {bolStored || processDone ? (
                      <a
                        className="dp-order__bol-view"
                        href={`/api/orders/${props.orderId}/documents/bill-of-lading`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Eye size={14} strokeWidth={2.4} aria-hidden />
                        View
                      </a>
                    ) : null}
                    {!readOnly ? (
                      <button
                        type="button"
                        className="dp-order__bol-remove"
                        onClick={removeBol}
                        disabled={pending || processing}
                        aria-label="Remove Bill of Lading"
                      >
                        <X size={14} strokeWidth={2.6} aria-hidden />
                        Remove
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                <label className="dp-order__bol-drop">
                  <span className="dp-order__bol-drop-ico" aria-hidden>
                    <CloudUpload size={22} strokeWidth={2} />
                  </span>
                  <span className="dp-order__bol-drop-title">Drop file here</span>
                  <span className="dp-order__bol-drop-copy">
                    or browse from your device
                  </span>
                  <span className="dp-order__bol-browse">Browse Files</span>
                  <span className="dp-order__bol-hint">Optional · PDF, JPG or PNG · Max 10 MB</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    hidden
                    disabled={pending || processing}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setBolFile(f);
                      setBolName(f?.name ?? "");
                      setBolSize(f?.size ?? 0);
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        </section>

        <section className="dp-order__card dp-order__activity">
          <div className="dp-order__card-head">
            <span className="dp-order__card-icon" aria-hidden>
              <ClipboardCheck size={18} />
            </span>
            <div>
              <h2>Delivery Processing Activity</h2>
              <p>Live status of booking, KPC submission, approvals and eTIMS.</p>
            </div>
          </div>
          <ol className="dp-order__timeline">
            {activityItems.map((item) => (
              <li key={item.key} className={`dp-order__timeline-item dp-order__timeline-item--${item.state}`}>
                <span className="dp-order__timeline-dot" aria-hidden>
                  {item.state === "done" ? <Check size={12} /> : null}
                </span>
                <div>
                  <div className="dp-order__timeline-label">{item.label}</div>
                  <div className="dp-order__timeline-meta">
                    {item.state === "done"
                      ? item.at
                        ? `Completed · ${when(item.at)}`
                        : "Completed"
                      : item.state === "active"
                        ? processing
                          ? "In progress"
                          : "Awaiting KPC delivery details"
                        : item.state === "failed"
                          ? props.process?.lastError || "Failed"
                          : "Pending"}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {failed && props.process?.lastError ? (
            <p className="dp-order__error">{props.process.lastError}</p>
          ) : null}
        </section>
      </div>

      {!readOnly && !processing ? (
        <div className="dp-order__kpc-actions">
          <div className="dp-order__kpc-note">
            Submitting the delivery details will automatically update the delivery in Odoo, approve and validate it,
            generate the invoice, submit it to KRA eTIMS and make all documents available to the dealer.
          </div>
          <div className="dp-order__kpc-buttons">
            {error ? <p className="dp-order__error">{error}</p> : null}
            <button type="button" className="dp-order__btn-secondary" disabled={pending || submitBusy} onClick={saveDraft}>
              Save as Draft
            </button>
            <button type="button" className="dp-order__btn-primary" disabled={pending || submitBusy} onClick={openReview}>
              <Check size={16} /> {failed ? "Review & Retry Submission" : "Submit Delivery Details"}
            </button>
          </div>
        </div>
      ) : null}

      {processing && !reviewOpen ? (
        <div className="dp-order__kpc-actions">
          <div className="dp-order__kpc-note">Delivery processing is running in Odoo. Keep this page open.</div>
          <div className="dp-order__kpc-buttons">
            <button type="button" className="dp-order__btn-primary dp-order__btn-primary--busy" disabled>
              <Loader2 size={16} className="dp-order__btn-spin" aria-hidden />
              {confirmLabel}
            </button>
          </div>
        </div>
      ) : null}

      {reviewOpen ? (
        <div className="dp-order__modal-root" role="dialog" aria-modal="true" aria-labelledby="kpc-review-title">
          <button
            type="button"
            className="dp-order__modal-backdrop"
            aria-label="Close"
            onClick={closeReview}
            disabled={submitBusy}
          />
          <div className="dp-order__modal dp-order__modal--review">
            <header className="dp-review__head">
              <div className="dp-review__head-main">
                <span className="dp-review__head-ico" aria-hidden>
                  <ClipboardCheck size={22} strokeWidth={2.1} />
                </span>
                <div>
                  <h2 id="kpc-review-title">Review & Confirm Delivery Details</h2>
                  <p>
                    Verify the KPC delivery information before submission. This will update the delivery in Odoo and
                    trigger approval, validation and invoice generation.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="dp-review__close"
                onClick={closeReview}
                disabled={submitBusy}
                aria-label="Close"
              >
                <X size={20} strokeWidth={2.25} />
              </button>
            </header>

            <div className="dp-review__body">
              <div className="dp-review__meta">
                <div className="dp-review__meta-item">
                  <span className="dp-review__meta-ico" aria-hidden>
                    <ClipboardList size={18} strokeWidth={2.15} />
                  </span>
                  <div className="dp-review__meta-copy">
                    <span className="dp-review__meta-label">Order Reference</span>
                    <strong className="dp-review__meta-value">{props.orderReference}</strong>
                  </div>
                </div>
                <div className="dp-review__meta-item">
                  <span className="dp-review__meta-ico" aria-hidden>
                    <Users size={18} strokeWidth={2.15} />
                  </span>
                  <div className="dp-review__meta-copy">
                    <span className="dp-review__meta-label">Dealer</span>
                    <strong className="dp-review__meta-value">{props.dealerName}</strong>
                  </div>
                </div>
                <div className="dp-review__meta-item">
                  <span className="dp-review__meta-ico" aria-hidden>
                    <MapPin size={18} strokeWidth={2.15} />
                  </span>
                  <div className="dp-review__meta-copy">
                    <span className="dp-review__meta-label">Station</span>
                    <strong className="dp-review__meta-value">{props.stationName}</strong>
                  </div>
                </div>
                <div className="dp-review__meta-item">
                  <span className="dp-review__meta-ico" aria-hidden>
                    <Warehouse size={18} strokeWidth={2.15} />
                  </span>
                  <div className="dp-review__meta-copy">
                    <span className="dp-review__meta-label">Depot</span>
                    <strong className="dp-review__meta-value">{props.depotName}</strong>
                  </div>
                </div>
              </div>

              <div className="dp-review__grid">
                <section className="dp-review__panel">
                  <header className="dp-review__panel-head">
                    <span className="dp-review__panel-ico" aria-hidden>
                      <Layers size={16} strokeWidth={2.2} />
                    </span>
                    <h3>Delivery Quantities</h3>
                  </header>
                  <div className="dp-review__table-wrap">
                    <table className="dp-review__table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Ordered Quantity</th>
                          <th>Vol @20 (Submitted)</th>
                          <th>Variance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line) => {
                          const vol = Number(String(line.volAt20).replace(/,/g, "")) || 0;
                          const variance = vol - line.orderedLitres;
                          return (
                            <tr key={line.product}>
                              <td>
                                <span className={`dp-order__fuel dp-order__fuel--${line.product.toLowerCase()}`}>
                                  {line.product}
                                </span>
                              </td>
                              <td>{formatLitres(line.orderedLitres)}</td>
                              <td>
                                <span className="dp-review__vol">
                                  {vol.toLocaleString("en-US", {
                                    minimumFractionDigits: 3,
                                    maximumFractionDigits: 3,
                                  })}{" "}
                                  L
                                </span>
                              </td>
                              <td>
                                {variance === 0
                                  ? "—"
                                  : `${variance > 0 ? "+" : ""}${variance.toFixed(3)} L`}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="dp-review__total">
                          <td>Total</td>
                          <td>{formatLitres(totalOrdered)}</td>
                          <td>
                            {totalVol
                              ? `${totalVol.toLocaleString("en-US", {
                                  minimumFractionDigits: 3,
                                  maximumFractionDigits: 3,
                                })} L`
                              : "—"}
                          </td>
                          <td />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                <div className="dp-review__side">
                  <section className="dp-review__panel">
                    <header className="dp-review__panel-head">
                      <h3>Bill of Lading (KPC) · optional</h3>
                    </header>
                    <div className="dp-review__bol">
                      <span className="dp-review__bol-pdf" aria-hidden>
                        <FileText size={22} strokeWidth={2} />
                      </span>
                      <div className="dp-review__bol-copy">
                        <div className="dp-review__bol-name">
                          {bolName || bolFile?.name || "Not uploaded"}
                        </div>
                        {bolSize || bolFile?.size ? (
                          <div className="dp-review__bol-size">
                            {((bolFile?.size ?? bolSize) / (1024 * 1024)).toFixed(1)} MB
                          </div>
                        ) : (
                          <div className="dp-review__bol-size">Optional — delivery will proceed with Vol @20 only</div>
                        )}
                        {bolName || bolFile ? (
                          <div className="dp-review__bol-ok">
                            <Check size={13} strokeWidth={2.5} aria-hidden />
                            Uploaded successfully
                          </div>
                        ) : null}
                      </div>
                      {props.draft?.bolStoragePath ? (
                        <a
                          className="dp-review__bol-view"
                          href={`/api/orders/${props.orderId}/documents/bill-of-lading`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Eye size={15} strokeWidth={2.2} aria-hidden />
                          View
                        </a>
                      ) : null}
                    </div>
                  </section>

                  <section className="dp-review__panel">
                    <header className="dp-review__panel-head">
                      <h3>Transport Information</h3>
                    </header>
                    <dl className="dp-review__transport">
                      <div>
                        <dt>Driver</dt>
                        <dd>{props.driverName || "—"}</dd>
                      </div>
                      <div>
                        <dt>Truck No.</dt>
                        <dd>{props.truckPlate || "—"}</dd>
                      </div>
                    </dl>
                  </section>
                </div>
              </div>

              <section className="dp-review__next">
                <header className="dp-review__next-head">
                  <span className="dp-review__panel-ico" aria-hidden>
                    <Settings size={15} strokeWidth={2.2} />
                  </span>
                  <h3>What happens next?</h3>
                </header>
                <ol className="dp-review__flow">
                  {[
                    { key: "odoo", label: "Update Delivery in Odoo", Icon: Truck, badge: null },
                    { key: "hod", label: "Sales HOD Approval", Icon: UserRound, badge: "Automatic" },
                    { key: "sa", label: "Stock Accountant Validation", Icon: Layers, badge: "Automatic" },
                    { key: "inv", label: "Generate Invoice", Icon: FileText, badge: "Automatic" },
                    {
                      key: "etims",
                      label: "KRA eTIMS Submission & Confirmation",
                      Icon: ShieldCheck,
                      badge: "Automatic",
                      etims: true,
                    },
                    { key: "docs", label: "Distribute Final Documents", Icon: Mail, badge: "Dealer & Depot" },
                  ].map((step, index, arr) => (
                    <li key={step.key} className="dp-review__flow-item">
                      <div className="dp-review__flow-card">
                        <span className={`dp-review__flow-ico${step.etims ? " is-etims" : ""}`} aria-hidden>
                          {step.etims ? <span className="dp-review__etims">eTIMS</span> : <step.Icon size={18} strokeWidth={2.1} />}
                        </span>
                        <span className="dp-review__flow-label">{step.label}</span>
                        {step.badge ? <span className="dp-review__flow-badge">{step.badge}</span> : null}
                      </div>
                      {index < arr.length - 1 ? (
                        <ChevronRight className="dp-review__flow-arrow" size={16} strokeWidth={2.4} aria-hidden />
                      ) : null}
                    </li>
                  ))}
                </ol>
              </section>

              <div className="dp-review__alert" role="note">
                <span className="dp-review__alert-ico" aria-hidden>
                  <Info size={16} strokeWidth={2.3} />
                </span>
                <p>
                  By confirming, the delivery will be submitted for approval and validation automatically, the invoice
                  will be generated, sent to KRA eTIMS, and all documents will be distributed once confirmed.
                </p>
              </div>
            </div>

            <footer className="dp-review__foot">
              {error ? <p className="dp-order__error">{error}</p> : null}
              {(liveProcess?.lastError || props.process?.lastError) && failed && !error ? (
                <p className="dp-order__error">{liveProcess?.lastError || props.process?.lastError}</p>
              ) : null}
              <button
                type="button"
                className="dp-order__btn-secondary"
                onClick={closeReview}
                disabled={submitBusy}
              >
                Edit Details
              </button>
              <button
                type="button"
                className={`dp-order__btn-primary${submitBusy ? " dp-order__btn-primary--busy" : ""}${processDone ? " dp-order__btn-primary--success" : ""}`}
                onClick={confirmSubmit}
                disabled={submitBusy || processDone}
                aria-live="polite"
              >
                {processDone ? (
                  <Check size={16} strokeWidth={2.5} aria-hidden />
                ) : submitBusy ? (
                  <Loader2 size={16} className="dp-order__btn-spin" aria-hidden />
                ) : (
                  <Check size={16} strokeWidth={2.5} aria-hidden />
                )}
                {confirmLabel}
              </button>
            </footer>
          </div>
        </div>
      ) : null}

      {showSuccess ? (
        <div className="dp-order__modal-root" role="dialog" aria-modal="true" aria-labelledby="kpc-success-title">
          <button type="button" className="dp-order__modal-backdrop" aria-label="Close" onClick={ackSuccess} />
          <div className="dp-order__modal dp-order__modal--success">
            <header className="dp-order__modal-head dp-order__modal-head--success">
              <div className="dp-order__success-icon" aria-hidden>
                <Check size={28} />
              </div>
              <div>
                <h2 id="kpc-success-title">Delivery Processed Successfully</h2>
                <p>The delivery has been approved, validated and invoiced. The eTIMS invoice has been generated and distributed.</p>
              </div>
            </header>
            <div className="dp-order__modal-meta">
              <div><span>Order Reference</span><strong>{props.orderReference}</strong></div>
              <div><span>Dealer</span><strong>{props.dealerName}</strong></div>
              <div><span>Station</span><strong>{props.stationName}</strong></div>
              <div><span>Depot</span><strong>{props.depotName}</strong></div>
            </div>
            <div className="dp-order__success-banner">
              <Truck size={18} />
              <div>
                <strong>
                  Order Status Updated: <span className="dp-order__pill dp-order__pill--wait">Loading</span>
                </strong>
                <p>The order is now in the Loading stage. You can proceed to release the truck(s) once physical loading is complete.</p>
              </div>
            </div>
            <footer className="dp-order__modal-foot">
              <button type="button" className="dp-order__btn-secondary" onClick={ackSuccess}>
                View Order
              </button>
              <button type="button" className="dp-order__btn-primary" onClick={ackSuccess}>
                <Check size={16} /> Close
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </>
  );
}
