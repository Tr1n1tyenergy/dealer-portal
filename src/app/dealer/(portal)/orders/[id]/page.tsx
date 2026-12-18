import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Calculator,
  Calendar,
  Check,
  ChevronRight,
  Coins,
  Download,
  Droplets,
  ExternalLink,
  FileText,
  Fuel,
  Hourglass,
  Info,
  Layers,
  MapPin,
  StickyNote,
  Tag,
  Truck,
  Wallet,
} from "lucide-react";
import type { DealerOrderStatus } from "@prisma/client";
import { requireDealer } from "@/lib/session";
import { OrderTransportPanel } from "@/components/orders/order-transport";
import { transportFromOrder } from "@/lib/orders/transport";
import { prisma } from "@/lib/prisma";
import {
  dealerStatusLabel,
  dealerTrackerSteps,
  paymentStepDetail,
  type DealerTrackerStep,
} from "@/lib/orders/state-machine";
import { bankAccountByNumber, centsToAmount, paymentTotals } from "@/lib/orders/payments";
import { orderIsBooked } from "@/lib/orders/booked-docs";
import { formatKes } from "@/lib/orders/money";
import { OrderTrackingNav } from "@/components/dealer/order-tracking-nav";
import { DealerHeroActions } from "@/components/dealer/dealer-hero-actions";
import { PayPfiProvider } from "@/components/dealer/pay-pfi-context";
import { getCommittedAllocationCents } from "@/lib/credit/allocations";
import { getDealerCreditSummary } from "@/lib/credit/dealer-scope";
import { settlementForOrder } from "@/lib/credit/service";
import { payPfiForOrder } from "@/lib/dealer/pay-pfi";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import { DealerHeroMedia } from "@/components/dealer/dealer-hero-media";
import { OrderLiveRefresh } from "@/components/orders/order-live-refresh";
import { AmendmentNotice } from "@/components/dealer/amendment-notice";
import "@/components/dealer/order-tracking.css";
import "@/app/dealer/dealer-portal-hero.css";

function qtyFromAmendmentJson(raw: string, product: "PMS" | "AGO"): number {
  try {
    const data = JSON.parse(raw) as {
      pms?: number;
      ago?: number;
      lines?: Array<{ product?: string; quantityLitres?: number }>;
    };
    const direct = product === "PMS" ? data.pms : data.ago;
    if (direct != null) return Math.max(0, Number(direct) || 0);
    const line = data.lines?.find((l) => l.product === product);
    return Math.max(0, Number(line?.quantityLitres) || 0);
  } catch {
    return 0;
  }
}

function valueFromAmendmentJson(raw: string): string | null {
  try {
    const data = JSON.parse(raw) as {
      amountDue?: string | null;
      pfiAmount?: string | null;
      total?: string | null;
    };
    return data.pfiAmount || data.amountDue || data.total || null;
  } catch {
    return null;
  }
}

function formatLitres(n: number) {
  return `${n.toLocaleString()} L`;
}

function formatLongDate(date: Date | null | undefined) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function fuelSummaryLine(stationName: string, pms: number, ago: number) {
  const parts: string[] = [];
  if (pms > 0) parts.push(`${formatLitres(pms)} PMS`);
  if (ago > 0) parts.push(`${formatLitres(ago)} AGO`);
  if (parts.length === 0) parts.push("0 L");
  return `${stationName} Station · ${parts.join(" · ")}`;
}

function fuelOrderedLabel(pms: number, ago: number) {
  if (pms > 0 && ago > 0) {
    return `${formatLitres(pms)} PMS · ${formatLitres(ago)} AGO`;
  }
  if (pms > 0) return "PMS · Premium Motor Spirit";
  if (ago > 0) return "AGO · Automotive Gas Oil";
  return "No fuel lines";
}

function fuelOrderedVolume(pms: number, ago: number) {
  return formatLitres(pms + ago);
}

/** Headline + detail for the floating tracker card from live status. */
function trackerHeadline(status: DealerOrderStatus, steps: DealerTrackerStep[]) {
  const active = steps.find((s) => s.state === "active" || s.state === "attention");
  const label = dealerStatusLabel(status);

  switch (status) {
    case "SUBMITTED":
      return {
        title: "Order submitted",
        detail: "Your order has been received and is queued for commercial processing.",
      };
    case "ODOO_SYNC_PENDING":
    case "ODOO_SYNC_FAILED":
    case "QUOTATION_CREATING":
    case "QUOTATION_READY":
    case "PFI_PENDING":
      return {
        title: "Quotation in progress",
        detail: "Your order has been received and commercial processing is underway.",
      };
    case "PFI_ISSUED":
    case "AWAITING_PAYMENT":
      return {
        title: "Payment pending",
        detail: "Your Pro Forma Invoice is ready. Complete payment and Trinity will book the order.",
      };
    case "PAYMENT_SUBMITTED":
    case "PAYMENT_VERIFICATION":
      return {
        title: "Payment under review",
        detail: "Payment details have been received and are being verified by Trinity finance.",
      };
    case "PAYMENT_EXCEPTION":
      return {
        title: "Payment needs attention",
        detail: "Trinity finance couldn't verify your payment. Check the details below and submit them again.",
      };
    case "PAYMENT_CONFIRMED":
    case "ORDER_BOOKED":
      return {
        title: "Order booked",
        detail: "Payment is confirmed and Trinity is booking this order.",
      };
    case "WAITING_KRA_INVOICE":
      return {
        title: "Waiting for KRA invoice",
        detail: "The invoice has been sent to KRA. It will appear in your documents when KRA returns it.",
      };
    case "KRA_INVOICE_RECEIVED":
      return {
        title: "KRA invoice received",
        detail: "Your eTIMS invoice is in Documents, with the sale order and Pro Forma Invoice.",
      };
    case "DEPOT_DOCS_RECEIVED":
      return {
        title: "Depot received documents",
        detail: "The depot has the loading order and sale order. Loading starts after delivery processing.",
      };
    case "RELEASED_TO_DEPOT":
    case "LOADING":
    case "LOADED":
      return {
        title: "Loading",
        detail: "The depot is loading this order. It moves to On the way when the truck is released.",
      };
    case "DISPATCHED":
    case "IN_TRANSIT":
      return {
        title: "Your delivery is on the way",
        detail: "Your fuel order is in transit to the delivery station.",
      };
    case "DELIVERED":
    case "CLOSED":
      return {
        title: "Completed",
        detail: "This order was receipted at the station.",
      };
    case "CANCELLED":
      return { title: "Order cancelled", detail: "This order was cancelled and will not progress further." };
    case "REJECTED":
      return { title: "Order rejected", detail: "This order was rejected and will not progress further." };
    case "STOCK_EXCEPTION":
    case "DELIVERY_EXCEPTION":
      return {
        title: label,
        detail: "Trinity is resolving an exception on this order. Check back shortly or contact support.",
      };
    case "REQUIRES_AMENDMENT":
      return {
        title: "Needs update",
        detail: "This order needs an amendment before Trinity can continue processing.",
      };
    default:
      return {
        title: active?.label ?? label,
        detail: "Track each stage of this order as Trinity processes it.",
      };
  }
}

function stageBadge(steps: DealerTrackerStep[], stopped: string | null) {
  if (stopped) return "Stopped";
  const activeIndex = steps.findIndex((s) => s.state === "active" || s.state === "attention");
  if (activeIndex >= 0) return `Stage ${activeIndex + 1} of ${steps.length}`;
  if (steps.every((s) => s.state === "done")) return `Stage ${steps.length} of ${steps.length}`;
  return `Stage — of ${steps.length}`;
}

function stepSecondary(item: DealerTrackerStep) {
  if (item.state === "done") return "Done";
  if (item.state === "pending") return "Pending";
  if (item.state === "stopped") return "—";
  return item.note ?? (item.state === "attention" ? "Needs attention" : "In progress");
}

/** Document badges follow the same tracker as the progress bar. */
function docState(
  kind: "quotation" | "pfi" | "payment" | "delivery",
  steps: DealerTrackerStep[],
  status: DealerOrderStatus,
  hasPfi: boolean,
) {
  const stateOf = (key: DealerTrackerStep["key"]) => steps.find((s) => s.key === key)?.state;
  if (kind === "quotation") {
    if (hasPfi || stateOf("quotation") === "done") return { label: "Ready", tone: "ready" as const };
    const quotation = stateOf("quotation");
    if (quotation === "active" || quotation === "attention") {
      return { label: "Processing", tone: "processing" as const };
    }
    return { label: "Pending", tone: "pending" as const };
  }
  if (kind === "pfi") {
    if (hasPfi) return { label: "Ready", tone: "ready" as const };
    return { label: "Pending", tone: "pending" as const };
  }
  if (kind === "payment") {
    if (stateOf("payment") === "done") return { label: "Ready", tone: "ready" as const };
    if (status === "AWAITING_PAYMENT" || status === "PFI_ISSUED") {
      return { label: "Action needed", tone: "processing" as const };
    }
    return { label: "Pending", tone: "pending" as const };
  }
  if (stateOf("delivered") === "done") return { label: "Ready", tone: "ready" as const };
  return { label: "Pending", tone: "pending" as const };
}

export default async function DealerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireDealer();
  const { id } = await params;
  const orgId = session.user.dealerOrganizationId!;
  const [order, siblings, latestAmendment] = await Promise.all([
    prisma.dealerOrder.findFirst({
      where: { id, dealerOrganizationId: orgId },
      include: { station: true, dealerOrganization: { select: { name: true } }, lines: true, transports: { orderBy: { position: "asc" } }, proforma: true, payments: true, documents: true },
    }),
    prisma.dealerOrder.findMany({
      where: { dealerOrganizationId: orgId },
      orderBy: { createdAt: "desc" },
      select: { id: true, reference: true, station: { select: { name: true } } },
    }),
    prisma.orderAmendment.findFirst({
      where: { orderId: id },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!order) notFound();

  const navOrders = siblings.map((item) => ({
    id: item.id,
    reference: item.reference,
    stationName: item.station.name,
  }));

  const tracker = dealerTrackerSteps(order.status);
  const [allocatedCreditCents, settlement, creditSummary] = await Promise.all([
    getCommittedAllocationCents(order.id),
    settlementForOrder(order.id),
    getDealerCreditSummary(orgId).catch(() => null),
  ]);
  const totals = paymentTotals(order.proforma?.amount ?? order.amountDue, order.payments);
  const settledPct =
    settlement.pfiValueCents && settlement.pfiValueCents > 0
      ? Math.min(100, Math.round((settlement.actualSettledCents / settlement.pfiValueCents) * 10000) / 100)
      : 0;
  const receiptShare =
    settlement.actualSettledCents > 0
      ? Math.round((settlement.receiptedCents / settlement.actualSettledCents) * 100)
      : 0;
  const creditShare = Math.max(0, 100 - receiptShare);
  const partiallySettled =
    settlement.actualSettledCents > 0 && settlement.outstandingCents > 0;
  const fullySettled = settlement.financiallyEligibleForBooking;
  const partPaid = paymentStepDetail(totals);
  const payments = [...order.payments].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const pms = order.lines.find((l) => l.product === "PMS")?.quantityLitres ?? 0;
  const ago = order.lines.find((l) => l.product === "AGO")?.quantityLitres ?? 0;
  let awaitingQuotationApproval = false;
  if (order.status === "PAYMENT_CONFIRMED" && order.odooQuotationId) {
    try {
      const odoo = getOdooClient();
      if (odoo.mode === "live") {
        const q = await odoo.getQuotation(order.odooQuotationId);
        const approval = (q?.approvalStatus || "").toLowerCase();
        awaitingQuotationApproval = Boolean(approval && approval !== "approved" && approval !== "sale");
      }
    } catch {
      awaitingQuotationApproval = false;
    }
  }
  const headline = trackerHeadline(order.status, tracker.steps);
  const badgeLabel =
    order.status === "SUBMITTED"
      ? "Order Submitted"
      : awaitingQuotationApproval
        ? "Awaiting quotation approval"
        : partPaid && order.status === "AWAITING_PAYMENT"
          ? "Part paid"
          : dealerStatusLabel(order.status);
  const badgeTone =
    order.status === "CANCELLED" || order.status === "REJECTED"
      ? "danger"
      : order.status === "PAYMENT_EXCEPTION" ||
          order.status === "STOCK_EXCEPTION" ||
          order.status === "DELIVERY_EXCEPTION" ||
          order.status === "REQUIRES_AMENDMENT"
        ? "warn"
        : order.status === "AWAITING_PAYMENT" || order.status === "PFI_ISSUED"
          ? "warn"
          : order.status === "DELIVERED" || order.status === "CLOSED"
            ? "ok"
            : "ok";
  const stageLabel = stageBadge(tracker.steps, tracker.stopped);

  const stored = new Map(order.documents.map((document) => [document.kind, document]));
  const booked = orderIsBooked(order.status);
  const confirmedPayment = order.payments.some((payment) => payment.status === "CONFIRMED");
  const settlementBadge = fullySettled
    ? { label: "Fully settled", tone: "ok" as const }
    : partiallySettled
      ? { label: "Partially settled", tone: "partial" as const }
      : { label: "Unsettled", tone: "open" as const };
  const settlementNotice = fullySettled
    ? booked
      ? "This order is fully settled and has been booked. No further payment is required."
      : awaitingQuotationApproval
        ? "Payment is complete. Booking continues once quotation approval is finished."
        : "Payment is complete. Your order is awaiting processing."
    : settlement.additionalCreditCents > 0 && settlement.outstandingCents > 0
      ? `Available customer credit (${formatKes(settlement.additionalCredit)}) may be applied when verified payments cover the remainder. It is not deducted from the outstanding balance until allocated.`
      : `Your order will automatically be booked once confirmed payments and eligible customer credit cover the full PFI value${awaitingQuotationApproval ? ", and quotation approval is complete" : ""}.`;
  const fileDoc = (kind: string, title: string) => {
    const ready = stored.has(kind);
    return {
      key: kind,
      title,
      href: ready ? `/api/orders/${order.id}/documents/${kind}` : null,
      label: ready ? "Ready" : "Pending",
      tone: ready ? ("ready" as const) : ("pending" as const),
      action: "view" as const,
    };
  };
  const docs = [
    {
      key: "quotation" as const,
      title: "Sales quotation",
      href: booked ? `/api/orders/${order.id}/quotation` : null,
      ...docState("quotation", tracker.steps, order.status, Boolean(order.proforma)),
      action: "download" as const,
    },
    fileDoc("sale-order", "Sale order"),
    {
      key: "pfi" as const,
      title: "Pro Forma Invoice (PFI)",
      href: order.proforma ? `/api/orders/${order.id}/pfi` : null,
      ...(order.proforma && (order.proforma.revision ?? 1) > 1
        ? { label: "Revised", tone: "processing" as const }
        : docState("pfi", tracker.steps, order.status, Boolean(order.proforma))),
      action: "view" as const,
    },
    fileDoc("etims-invoice", "eTIMS invoice"),
    {
      key: "payment" as const,
      title: "Payment confirmation",
      href: booked && confirmedPayment ? `/api/orders/${order.id}/payment-confirmation` : null,
      ...docState("payment", tracker.steps, order.status, Boolean(order.proforma)),
      action: "download" as const,
    },
    {
      key: "delivery" as const,
      title: "Delivery note",
      href: null as string | null,
      ...docState("delivery", tracker.steps, order.status, Boolean(order.proforma)),
      action: "download" as const,
    },
  ];

  return (
    <div className="ot">
      <OrderLiveRefresh orderId={order.id} />
      <section className="ot__hero">
        <DealerHeroMedia />
        <div className="ot__hero-veil" aria-hidden />
        <div className="ot__hero-inner">
          <nav className="ot__crumbs" aria-label="Breadcrumb">
            <Link href="/dealer/orders" className="ot__crumb">
              Orders
            </Link>
            <ChevronRight className="ot__crumb-sep" size={14} strokeWidth={2.4} aria-hidden />
            <span className="ot__crumb is-current">Order Tracking</span>
            <ChevronRight className="ot__crumb-sep" size={14} strokeWidth={2.4} aria-hidden />
            <span className="ot__crumb is-leaf">{order.reference}</span>
          </nav>

          <h1>{order.reference}</h1>
          <p className="ot__sub">{fuelSummaryLine(order.station.name, pms, ago)}</p>

          <div className="ot__hero-meta">
            <span className={`ot__status-pill is-${badgeTone}`}>{badgeLabel}</span>
            <span className="ot__submitted">Submitted {formatDateTime(order.createdAt)}</span>
          </div>

          {/* Pay on this page pays this order, not the oldest PFI the layout picks. */}
          <PayPfiProvider
            value={
              fullySettled || awaitingQuotationApproval
                ? null
                : payPfiForOrder(order, {
                    allocatedCreditCents,
                    awaitingQuotationApproval,
                    availableCreditLabel: creditSummary?.availableLabel ?? null,
                    availableCreditStatus: creditSummary?.statusLabel ?? null,
                    availableCreditKnown: creditSummary?.availableKnown ?? false,
                  })
            }
          >
            <DealerHeroActions />
          </PayPfiProvider>
          {fullySettled && !booked && !awaitingQuotationApproval ? (
            <p className="ot__funded-note">Payment complete. Your order is awaiting processing.</p>
          ) : null}
          {fullySettled && awaitingQuotationApproval ? (
            <p className="ot__funded-note">Payment complete. Your order is awaiting quotation approval.</p>
          ) : null}
        </div>
      </section>

      <div className="ot__inner">
        <div className="ot__tracker-stack">
          <article className="ot__tracker">
            <header className="ot__tracker-head">
              <div className="ot__tracker-lead">
                <span className="ot__tracker-icon" aria-hidden>
                  <Truck size={22} strokeWidth={2.2} />
                </span>
                <div>
                  <div className="ot__tracker-kicker">Current order status</div>
                  <h2>{headline.title}</h2>
                  <p>{headline.detail}</p>
                </div>
              </div>
              <span className="ot__stage-pill">{stageLabel}</span>
            </header>

            {tracker.stopped ? <p className="ot__stopped">{tracker.stopped}</p> : null}

            <ol
              className={`ot__progress ${tracker.stopped ? "is-stopped" : ""}`}
              aria-label="Order progress"
            >
              {tracker.steps.map((item, index) => {
                const next = tracker.steps[index + 1];
                const connectorClass =
                  item.state === "done"
                    ? next && next.state !== "done"
                      ? "is-active"
                      : "is-done"
                    : "";
                const isCurrent = item.state === "active" || item.state === "attention";
                return (
                  <li
                    key={item.key}
                    className={`ot__progress-step is-${item.state}`}
                    aria-current={isCurrent ? "step" : undefined}
                  >
                    <div className="ot__progress-rail">
                      <div className="ot__progress-node">
                        <span className="ot__progress-dot">
                          {item.state === "done" ? (
                            <Check size={14} strokeWidth={3} />
                          ) : item.state === "attention" ? (
                            "!"
                          ) : (
                            index + 1
                          )}
                        </span>
                        <em>{item.label}</em>
                        <small>{item.key === "payment" && partPaid ? partPaid : stepSecondary(item)}</small>
                      </div>
                      {index < tracker.steps.length - 1 ? (
                        <span className={`ot__progress-line ${connectorClass}`} aria-hidden />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </article>
        </div>

        <div className="ot__tools" aria-label="Browse other orders">
          <OrderTrackingNav orders={navOrders} currentId={order.id} />
        </div>

        <div className="ot__grid">
          <article className="ot__card">
            <header className="ot__card-head">
              <div className="ot__card-title">
                <span className="ot__card-icon" aria-hidden>
                  <FileText size={18} strokeWidth={2.2} />
                </span>
                <h2>Order Details</h2>
              </div>
              <span className="ot__ref-pill">{order.reference}</span>
            </header>

            <div className="ot__summary-tiles">
              <div className="ot__tile is-fuel">
                <span className="ot__tile-icon" aria-hidden>
                  <Fuel size={18} strokeWidth={2.2} />
                </span>
                <div className="ot__tile-copy">
                  <span className="ot__tile-label">Fuel Ordered</span>
                  <strong>{fuelOrderedVolume(pms, ago)}</strong>
                  <em>{fuelOrderedLabel(pms, ago)}</em>
                </div>
                <Droplets className="ot__tile-watermark" size={72} strokeWidth={1.2} aria-hidden />
              </div>

              <div className="ot__tile is-station">
                <span className="ot__tile-icon" aria-hidden>
                  <MapPin size={18} strokeWidth={2.2} />
                </span>
                <div className="ot__tile-copy">
                  <span className="ot__tile-label">Delivery Station</span>
                  <strong>{order.station.name}</strong>
                  <em>Requested delivery: {formatLongDate(order.requestedDeliveryDate)}</em>
                </div>
                <Fuel className="ot__tile-watermark" size={72} strokeWidth={1.2} aria-hidden />
              </div>
            </div>

            {pms > 0 && ago > 0 ? (
              <div className="ot__product-split" aria-label="Product quantities">
                <div className="ot__product-chip is-pms">
                  <span>PMS</span>
                  <strong>{formatLitres(pms)}</strong>
                </div>
                <div className="ot__product-chip is-ago">
                  <span>AGO</span>
                  <strong>{formatLitres(ago)}</strong>
                </div>
              </div>
            ) : null}

            <ul className="ot__facts">
              <li>
                <span className="ot__fact-icon" aria-hidden>
                  <Calendar size={14} />
                </span>
                <span className="ot__fact-label">Order date</span>
                <strong>{formatDateTime(order.createdAt)}</strong>
              </li>
              <li>
                <span className="ot__fact-icon" aria-hidden>
                  <Tag size={14} />
                </span>
                <span className="ot__fact-label">Your reference</span>
                <strong>{order.dealerReference || "Not provided"}</strong>
              </li>
              <li>
                <span className="ot__fact-icon" aria-hidden>
                  <StickyNote size={14} />
                </span>
                <span className="ot__fact-label">Notes</span>
                <strong>{order.notes || "None"}</strong>
              </li>
            </ul>
            <div className="po__review-transport">
              <div className="po-tx__title-row">
                <h3>Transportation</h3>
              </div>
              <OrderTransportPanel lines={order.transports.map(transportFromOrder)} />
            </div>
          </article>

          <article className="ot__card ot__docs-card">
            <header className="ot__card-head">
              <div className="ot__card-title">
                <span className="ot__card-icon" aria-hidden>
                  <FileText size={18} strokeWidth={2.2} />
                </span>
                <h2>Documents</h2>
              </div>
            </header>

            <ul className="ot__docs">
              {docs.map((doc) => {
                return (
                  <li key={doc.key} className="ot__doc">
                    <span className="ot__doc-icon" aria-hidden>
                      <FileText size={16} strokeWidth={2.2} />
                    </span>
                    <div className="ot__doc-copy">
                      <strong>{doc.title}</strong>
                      <em className={`ot__pill is-${doc.tone}`}>{doc.label}</em>
                      {doc.key === "pfi" && latestAmendment ? (
                        <AmendmentNotice
                          amendment={{
                            createdAtLabel: formatDateTime(latestAmendment.createdAt),
                            beforePms: qtyFromAmendmentJson(latestAmendment.beforeJson, "PMS"),
                            afterPms: qtyFromAmendmentJson(latestAmendment.afterJson, "PMS"),
                            beforeAgo: qtyFromAmendmentJson(latestAmendment.beforeJson, "AGO"),
                            afterAgo: qtyFromAmendmentJson(latestAmendment.afterJson, "AGO"),
                            beforeValue: valueFromAmendmentJson(latestAmendment.beforeJson),
                            afterValue: valueFromAmendmentJson(latestAmendment.afterJson),
                            pfiNumber: latestAmendment.pfiNumber,
                            pfiRevision: latestAmendment.pfiRevision,
                          }}
                        />
                      ) : null}
                    </div>
                    {doc.href ? (
                      <a
                        className="ot__doc-action"
                        href={doc.href}
                        target="_blank"
                        rel="noopener"
                        download={doc.action === "download" ? true : undefined}
                      >
                        {doc.action === "download" ? (
                          <>
                            Download
                            <Download size={14} strokeWidth={2.2} aria-hidden />
                          </>
                        ) : (
                          <>
                            View
                            <ExternalLink size={14} strokeWidth={2.2} aria-hidden />
                          </>
                        )}
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="ot__doc-action is-disabled"
                        disabled
                        aria-disabled="true"
                        title={
                          doc.tone === "ready"
                            ? "Download will be available once the order is booked"
                            : "Document not available yet"
                        }
                      >
                        {doc.action === "view" ? "View" : "Download"}
                        {doc.action === "view" ? (
                          <ExternalLink size={14} strokeWidth={2.2} aria-hidden />
                        ) : (
                          <Download size={14} strokeWidth={2.2} aria-hidden />
                        )}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </article>
        </div>

        <article className="ot__card ot__settle">
          <header className="ot__card-head">
            <div className="ot__card-title">
              <span className="ot__card-icon" aria-hidden>
                <Wallet size={18} strokeWidth={2.2} />
              </span>
              <h2>Payment &amp; Credit Summary</h2>
            </div>
            <span className={`ot__settle-pill is-${settlementBadge.tone}`}>{settlementBadge.label}</span>
          </header>
          <div className="ot__settle-grid">
            <div className="ot__settle-cell is-blue">
              <span className="ot__settle-ico" aria-hidden>
                <Coins size={18} strokeWidth={2.1} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Full PFI Value</div>
                <div className="ot__settle-amount">{settlement.pfiValue ? formatKes(settlement.pfiValue) : "—"}</div>
              </div>
            </div>
            <div className="ot__settle-cell is-green">
              <span className="ot__settle-ico" aria-hidden>
                <Check size={18} strokeWidth={2.4} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Confirmed Payments</div>
                <div className="ot__settle-amount">{formatKes(settlement.receipted)}</div>
              </div>
            </div>
            <div className="ot__settle-cell is-blue">
              <span className="ot__settle-ico" aria-hidden>
                <Layers size={18} strokeWidth={2.1} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Customer Credit Applied</div>
                <div className="ot__settle-amount">{formatKes(settlement.allocatedCredit)}</div>
              </div>
            </div>
            <div className="ot__settle-cell is-plain">
              <span className="ot__settle-ico" aria-hidden>
                <Hourglass size={18} strokeWidth={2.1} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Pending Verification</div>
                <div className="ot__settle-amount">{formatKes(settlement.pending)}</div>
              </div>
            </div>
            <div className="ot__settle-cell is-plain">
              <span className="ot__settle-ico" aria-hidden>
                <Calculator size={18} strokeWidth={2.1} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Total Settled</div>
                <div className="ot__settle-amount">
                  {formatKes(
                    centsToAmount(
                      Math.min(settlement.actualSettledCents, settlement.pfiValueCents ?? settlement.actualSettledCents),
                    ),
                  )}
                </div>
              </div>
            </div>
            <div className="ot__settle-cell is-gold">
              <span className="ot__settle-ico" aria-hidden>
                <Wallet size={18} strokeWidth={2.1} />
              </span>
              <div className="ot__settle-copy">
                <div className="ot__settle-label">Outstanding Balance</div>
                <div className="ot__settle-amount">{formatKes(settlement.outstanding)}</div>
              </div>
            </div>
          </div>
          <div
            className="ot__settle-progress"
            aria-label={`Settlement ${settledPct}%. Confirmed payments ${formatKes(settlement.receipted)}. Customer credit applied ${formatKes(settlement.allocatedCredit)}.`}
          >
            <div className="ot__settle-progress-head">
              <h3>Payment Settlement Progress</h3>
              <span className="ot__settle-pct">{settledPct}%</span>
            </div>
            <div className="ot__settle-bar">
              <span style={{ width: `${settledPct}%` }}>
                <i style={{ width: `${receiptShare}%` }} />
                <b style={{ width: `${creditShare}%` }} />
              </span>
            </div>
            {settlement.allocatedCreditCents > 0 ? (
              <div className="ot__settle-legend">
                <span>
                  <i className="is-r" /> Receipted
                </span>
                <span>
                  <i className="is-a" /> Credit applied
                </span>
              </div>
            ) : null}
          </div>
          <p className="ot__settle-note">
            <Info size={16} strokeWidth={2.2} aria-hidden />
            <span>{settlementNotice}</span>
          </p>
          {payments.length ? (
            <details className="ot__settle-txns">
              <summary>Payment transactions ({payments.length})</summary>
              <ul className="ot__pays">
                {payments.map((p) => {
                  const account = bankAccountByNumber(p.bankAccountNumber);
                  const tone = p.status === "CONFIRMED" ? "good" : p.status === "REJECTED" ? "bad" : "wait";
                  const label =
                    p.status === "CONFIRMED" ? "Confirmed" : p.status === "REJECTED" ? "Flagged" : "Waiting for Trinity";
                  return (
                    <li key={p.id} className="ot__txn">
                      <div className="ot__pay-main">
                        <strong>
                          {p.method === "MPESA_CODE"
                            ? `M-PESA · ${p.mpesaCode}`
                            : `Manual · ${p.bankReference ?? "no reference"}`}
                        </strong>
                        <span className="ot__pay-meta">
                          {formatDateTime(p.createdAt)}
                          {account ? ` · ${account.bank.split(" ")[0]} ${account.accountNumber}` : ""}
                        </span>
                        {p.status === "REJECTED" && p.reviewNote ? (
                          <span className="ot__pay-note">Flagged: “{p.reviewNote}”</span>
                        ) : null}
                      </div>
                      <div className="ot__pay-side">
                        <b>{formatKes(p.amount)}</b>
                        <em className={`ot__pay-chip is-${tone}`}>{label}</em>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}
        </article>
      </div>
    </div>
  );
}
