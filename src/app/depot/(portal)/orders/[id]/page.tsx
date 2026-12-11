import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  Paperclip,
  Truck,
  Warehouse,
} from "lucide-react";
import { canActOnDepotOrder } from "@/lib/access";
import { ReleaseTruckButton } from "@/components/depot/release-truck-button";
import { KpcDeliveryPanel } from "@/components/depot/kpc-delivery-panel";
import { resolveActorDepot } from "@/lib/depots/catalog";
import { DEPOT_AWAITING_LOADING, depotStageLabel, depotStageTone } from "@/lib/depots/home";
import { depotDetailTrackerSteps } from "@/lib/depots/orders-tracker";
import { getKpcDeliveryState, resumeDeliveryProcess } from "@/lib/orders/kpc-delivery";
import { prisma } from "@/lib/prisma";
import { formatLitres } from "@/lib/retail/staff-home";
import { requireDepot } from "@/lib/session";
import { cn } from "@/lib/utils";
import { OrderLiveRefresh } from "@/components/orders/order-live-refresh";
import { stationDisplayName } from "@/lib/stations/display";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/depot/depot-home.css";
import "@/app/depot/depot-order-detail.css";

/** KPC submit awaits Odoo approve → validate → eTIMS in the same server action. */
export const maxDuration = 300;

const DOC_KINDS = [
  { kind: "gate-pass", label: "Gate Pass" },
  { kind: "loading-order", label: "Loading Order" },
  { kind: "sale-order", label: "Sales Order" },
  { kind: "bill-of-lading", label: "Bill of Lading (KPC)" },
  { kind: "etims-invoice", label: "eTIMS Invoice" },
] as const;

function when(at: Date | null | undefined) {
  if (!at) return null;
  return at.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });
}

function shortWhen(at: Date | null | undefined) {
  if (!at) return null;
  return at.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });
}

export default async function DepotOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireDepot();
  const { id } = await params;
  const depot = await resolveActorDepot(session.user.depotId);

  const order = await prisma.dealerOrder.findUnique({
    where: { id },
    include: {
      dealerOrganization: { select: { name: true } },
      station: { select: { name: true, tradingName: true } },
      depot: { select: { id: true, name: true, code: true } },
      lines: true,
      transports: { orderBy: { position: "asc" } },
      documents: true,
      history: { orderBy: { createdAt: "asc" }, take: 40 },
    },
  });

  if (!order || !canActOnDepotOrder(session.user, order.depotId)) notFound();

  const { draft: kpcDraft, process: kpcProcess } = await getKpcDeliveryState(order.id);
  if (
    kpcProcess &&
    (kpcProcess.status === "QUEUED" || kpcProcess.status === "RUNNING" || kpcProcess.status === "FAILED") &&
    !order.etimsInvoiceNumber
  ) {
    resumeDeliveryProcess(kpcProcess.id);
  }

  const totalL = order.lines.reduce((s, l) => s + l.quantityLitres, 0);
  const pms = order.lines.find((l) => l.product === "PMS")?.quantityLitres ?? 0;
  const ago = order.lines.find((l) => l.product === "AGO")?.quantityLitres ?? 0;
  const docsByKind = Object.fromEntries(order.documents.map((d) => [d.kind, d]));
  const releasedCount = order.transports.filter((t) => t.releasedAt).length;
  const legacyReleaseOk = order.status === "DEPOT_DOCS_RECEIVED" && Boolean(order.etimsInvoiceNumber);
  const canReleaseOrder =
    DEPOT_AWAITING_LOADING.includes(order.status) || legacyReleaseOk;
  const awaitingKpc =
    (order.status === "DEPOT_DOCS_RECEIVED" || order.status === "ORDER_BOOKED") && !order.etimsInvoiceNumber;
  const showKpcPanel =
    awaitingKpc ||
    Boolean(kpcProcess) ||
    Boolean(docsByKind["bill-of-lading"]) ||
    order.status === "LOADING" ||
    order.status === "LOADED" ||
    order.status === "RELEASED_TO_DEPOT";
  const historyTo = (status: string) =>
    order.history.find((h) => h.toStatus === status)?.createdAt ?? null;

  const stationName = stationDisplayName(order.station);
  const productLine = order.lines.map((l) => l.product).filter(Boolean).join(" & ") || "—";
  const products = order.lines
    .filter((l) => l.product === "PMS" || l.product === "AGO")
    .map((l) => ({ product: l.product as "PMS" | "AGO", orderedLitres: l.quantityLitres }));

  const steps = depotDetailTrackerSteps(order.status, {
    bookedAt: historyTo("DEPOT_DOCS_RECEIVED") || historyTo("ORDER_BOOKED"),
    loadingAt: historyTo("LOADING") || historyTo("RELEASED_TO_DEPOT") || order.loadingStartedAt,
    transitAt: order.dispatchedAt || historyTo("IN_TRANSIT") || historyTo("DISPATCHED"),
    deliveredAt: order.deliveredAt || historyTo("DELIVERED"),
  });

  const headerTransport =
    order.transports.find((t) => !t.releasedAt) ?? order.transports[0] ?? null;
  const showHeaderRelease = canReleaseOrder && releasedCount < Math.max(order.transports.length, 1);
  const progressNoteFor = (step: (typeof steps)[number], stamp: string | null) => {
    if (step.key === "loading" && order.status === "DEPOT_DOCS_RECEIVED" && !order.etimsInvoiceNumber) {
      if (kpcProcess?.status === "RUNNING" || kpcProcess?.status === "QUEUED") {
        return stamp ? `Processing, ${stamp}` : "Processing delivery details";
      }
      return "Awaiting KPC delivery details";
    }
    if (step.state === "done") return stamp ? `Completed, ${stamp}` : "Completed";
    if (step.state === "active") return stamp ? `In progress, ${stamp}` : "In progress";
    return "Pending";
  };

  return (
    <div className="dp-order">
      <OrderLiveRefresh orderId={order.id} />
      <header className="so-hero" aria-label="Order hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Orders / Order Details</div>
          <h1>Order Details</h1>
          <p>
            View order information, submit delivery details and release trucks once loading is complete.
          </p>
        </div>
      </header>

      <div className="dp-order__shell">
        <section className="dp-order__hero-card" aria-label="Order status">
          <div className="dp-order__top">
            <div>
              <Link href="/depot/orders" className="dp-order__back">
                <ArrowLeft size={14} aria-hidden /> Back to Orders
              </Link>
              <div className="dp-order__ref-row">
                <h2>{order.reference}</h2>
                <span className={`dp-stage dp-stage--${depotStageTone(order.status)}`}>
                  {depotStageLabel(order.status)}
                </span>
              </div>
              <p className="dp-order__meta">
                {order.dealerOrganization.name} · {productLine} · Total: {formatLitres(totalL)}
              </p>
            </div>

            <div className="dp-order__actions">
              {showHeaderRelease ? (
                <ReleaseTruckButton
                  orderId={order.id}
                  orderReference={order.reference}
                  transportId={headerTransport?.id ?? null}
                  truckPlate={
                    headerTransport?.truckPlate || order.truckRegistration || "—"
                  }
                  driverName={headerTransport?.driverName || order.driverName || "—"}
                  depotName={order.depot?.name || depot?.name || "Depot"}
                  disabled={Boolean(headerTransport?.releasedAt)}
                  label="Release Truck(s)"
                  className="dp-release-btn--header"
                />
              ) : null}
              <span
                className="dp-order__info-btn"
                title="Release each truck once loading is complete. Eligibility follows depot workflow rules."
                aria-label="Release information"
              >
                <Info size={16} strokeWidth={2} aria-hidden />
              </span>
            </div>
          </div>

          <ol className="so-progress so-progress--detail dp-order__progress" aria-label="Order progress">
            {steps.map((step, index) => {
              const next = steps[index + 1];
              const connectorClass =
                step.state === "done"
                  ? next && next.state !== "done"
                    ? "is-active"
                    : "is-done"
                  : "";
              const isCurrent = step.state === "active";
              const stamp = shortWhen(step.at);
              const note = progressNoteFor(step, stamp);

              return (
                <li
                  key={step.key}
                  className={`so-progress__step is-${step.state}`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  <div className="so-progress__rail">
                    <div className="so-progress__node">
                      <span className="so-progress__dot">
                        {step.state === "done" ? <Check size={14} strokeWidth={3} /> : index + 1}
                      </span>
                      <span className="so-progress__label">{step.label}</span>
                      <small className="so-progress__note">{note}</small>
                    </div>
                    {index < steps.length - 1 ? (
                      <span className={`so-progress__line ${connectorClass}`} aria-hidden />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="dp-order__info-grid">
          <article className="dp-order__card">
            <header className="dp-order__card-head">
              <span className="dp-order__card-ico" aria-hidden>
                <FileText size={16} strokeWidth={2} />
              </span>
              <h3>Order Summary</h3>
            </header>
            <dl className="dp-order__kv">
              <div>
                <dt>Reference</dt>
                <dd>{order.reference}</dd>
              </div>
              <div>
                <dt>Sales Order</dt>
                <dd>{order.odooQuotationNumber || order.odooInvoiceNumber || "—"}</dd>
              </div>
              <div>
                <dt>Order Date</dt>
                <dd>{when(order.createdAt) ?? "—"}</dd>
              </div>
              <div>
                <dt>Requested Delivery</dt>
                <dd>
                  {order.requestedDeliveryDate
                    ? order.requestedDeliveryDate.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "Africa/Nairobi",
                      })
                    : "—"}
                </dd>
              </div>
              {pms > 0 ? (
                <div>
                  <dt>PMS</dt>
                  <dd>{formatLitres(pms)}</dd>
                </div>
              ) : null}
              {ago > 0 ? (
                <div>
                  <dt>AGO</dt>
                  <dd>{formatLitres(ago)}</dd>
                </div>
              ) : null}
            </dl>
            <div className="dp-order__total">
              <span>Total</span>
              <span>{formatLitres(totalL)}</span>
            </div>
          </article>

          <article className="dp-order__card">
            <header className="dp-order__card-head">
              <span className="dp-order__card-ico" aria-hidden>
                <MapPin size={16} strokeWidth={2} />
              </span>
              <h3>Dealer &amp; Destination</h3>
            </header>
            <dl className="dp-order__kv dp-order__kv--roomy">
              <div>
                <dt>Dealer</dt>
                <dd>{order.dealerOrganization.name}</dd>
              </div>
              <div>
                <dt>Station</dt>
                <dd>{stationName}</dd>
              </div>
              <div>
                <dt>Destination</dt>
                <dd>{stationName}</dd>
              </div>
            </dl>
          </article>

          <article className="dp-order__card">
            <header className="dp-order__card-head">
              <span className="dp-order__card-ico" aria-hidden>
                <Warehouse size={16} strokeWidth={2} />
              </span>
              <h3>Depot Information</h3>
            </header>
            <dl className="dp-order__kv dp-order__kv--roomy">
              <div>
                <dt>Depot</dt>
                <dd>{order.depot?.name || depot?.name || "—"}</dd>
              </div>
              <div>
                <dt>Depot Code</dt>
                <dd>{order.depot?.code || depot?.code || "—"}</dd>
              </div>
            </dl>
          </article>

          <article className="dp-order__card">
            <header className="dp-order__card-head">
              <span className="dp-order__card-ico" aria-hidden>
                <Paperclip size={16} strokeWidth={2} />
              </span>
              <h3>Order Documents</h3>
            </header>
            <ul className="dp-order__docs">
              {DOC_KINDS.filter((doc) => {
                if (doc.kind === "gate-pass" || doc.kind === "loading-order" || doc.kind === "sale-order") return true;
                // BOL / eTIMS only once they exist (or after KPC processing completed).
                return Boolean(docsByKind[doc.kind]);
              }).map((doc) => {
                const file = docsByKind[doc.kind];
                return (
                  <li key={doc.kind}>
                    <span className="dp-order__doc-ico" aria-hidden>
                      <FileText size={14} strokeWidth={2} />
                    </span>
                    <div className="dp-order__doc-body">
                      <strong>{doc.label}</strong>
                      <span title={file?.fileName ?? undefined}>
                        {file?.fileName ?? "Not attached yet"}
                      </span>
                    </div>
                    {file ? (
                      <span className="dp-order__doc-badge dp-order__doc-badge--ok">
                        <Check size={11} strokeWidth={3} aria-hidden /> Attached
                      </span>
                    ) : (
                      <span className="dp-order__doc-badge dp-order__doc-badge--pending">Pending</span>
                    )}
                    {file ? (
                      <a
                        className="dp-order__doc-open"
                        href={`/api/orders/${order.id}/documents/${doc.kind}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`View ${doc.label}`}
                        title={`View ${doc.label}`}
                      >
                        <ExternalLink size={13} strokeWidth={2.2} aria-hidden />
                      </a>
                    ) : (
                      <span className="dp-order__doc-open is-disabled" aria-hidden>
                        <ExternalLink size={13} strokeWidth={2.2} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </article>
        </div>

        {showKpcPanel ? (
          <KpcDeliveryPanel
            orderId={order.id}
            orderReference={order.reference}
            dealerName={order.dealerOrganization.name}
            stationName={stationName}
            depotName={order.depot?.name || depot?.name || "Depot"}
            products={products}
            driverName={headerTransport?.driverName || order.driverName}
            truckPlate={headerTransport?.truckPlate || order.truckRegistration}
            draft={
              kpcDraft
                ? {
                    linesJson: kpcDraft.linesJson,
                    bolFileName: kpcDraft.bolFileName,
                    bolByteSize: kpcDraft.bolByteSize,
                    bolStoragePath: kpcDraft.bolStoragePath,
                  }
                : null
            }
            process={
              kpcProcess
                ? {
                    id: kpcProcess.id,
                    status: kpcProcess.status,
                    stage: kpcProcess.stage,
                    stageJson: kpcProcess.stageJson,
                    lastError: kpcProcess.lastError,
                    completedAt: kpcProcess.completedAt?.toISOString() ?? null,
                    successAckedAt: kpcProcess.successAckedAt?.toISOString() ?? null,
                    submissionJson: kpcProcess.submissionJson,
                  }
                : null
            }
            hasEtims={Boolean(order.etimsInvoiceNumber)}
            orderStatus={order.status}
          />
        ) : null}

        {canReleaseOrder || !awaitingKpc ? (
        <section className="dp-order__trucks" aria-label="Truck loading and release">
          <header className="dp-order__trucks-head">
            <div className="dp-order__trucks-title">
              <span className="dp-order__card-ico" aria-hidden>
                <Truck size={16} strokeWidth={2} />
              </span>
              <div>
                <h3>Truck Loading &amp; Release</h3>
                <p>
                  {order.transports.length > 1
                    ? "This order has multiple trucks. Release each truck once it has been fully loaded."
                    : "Release the truck once loading is complete. The order advances to On the Way."}
                </p>
              </div>
            </div>
            {order.transports.length > 0 ? (
              <span className="dp-order__trucks-badge">
                {order.transports.length} Truck{order.transports.length === 1 ? "" : "s"} ·{" "}
                {releasedCount} Released
              </span>
            ) : null}
          </header>

          <div className="dp-order__table-wrap">
            <table className="dp-order__table">
              <colgroup>
                <col style={{ width: "5%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "15%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Truck No.</th>
                  <th scope="col">Driver</th>
                  <th scope="col">Driver EPRA</th>
                  <th scope="col">Truck EPRA</th>
                  <th scope="col">Capacity</th>
                  <th scope="col">Loading Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {order.transports.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="dp-order__empty">
                      No driver/truck records were attached at order placement.
                      {canReleaseOrder ? (
                        <div style={{ marginTop: "0.75rem" }}>
                          <ReleaseTruckButton
                            orderId={order.id}
                            orderReference={order.reference}
                            transportId={null}
                            truckPlate={order.truckRegistration || "—"}
                            driverName={order.driverName || "—"}
                            depotName={order.depot?.name || depot?.name || "Depot"}
                            className="dp-release-btn--row"
                          />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ) : (
                  order.transports.map((t, index) => {
                    const released = Boolean(t.releasedAt);
                    return (
                      <tr key={t.id} className={cn(!released && canReleaseOrder && "is-focus")}>
                        <td>{index + 1}</td>
                        <td>{t.truckPlate || "—"}</td>
                        <td>{t.driverName}</td>
                        <td>{t.driverEpra || "—"}</td>
                        <td>{t.truckEpra || "—"}</td>
                        <td>{t.capacityLitres ? formatLitres(t.capacityLitres) : "—"}</td>
                        <td>
                          <span className={`dp-stage dp-stage--${released ? "green" : "yellow"}`}>
                            {released ? "Released" : "Loading"}
                          </span>
                        </td>
                        <td>
                          {released ? (
                            <button type="button" className="dp-release-btn dp-release-btn--row" disabled>
                              Released
                            </button>
                          ) : canReleaseOrder ? (
                            <ReleaseTruckButton
                              orderId={order.id}
                              orderReference={order.reference}
                              transportId={t.id}
                              truckPlate={t.truckPlate || "—"}
                              driverName={t.driverName}
                              depotName={order.depot?.name || depot?.name || "Depot"}
                              className="dp-release-btn--row"
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
        ) : null}
      </div>
    </div>
  );
}
