import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  Building2,
  Calendar,
  Check,
  ClipboardList,
  FileText,
  Fuel,
  Info,
  Landmark,
  Layers,
  MapPin,
  Truck,
  Zap,
} from "lucide-react";
import { canUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireInternal } from "@/lib/session";
import { formatKes } from "@/lib/orders/money";
import { bankAccountByNumber, centsToAmount, paymentTotals, toCents } from "@/lib/orders/payments";
import { odooPaymentsEnabled } from "@/lib/integrations/odoo/config";
import { stageOf, statusLabel } from "@/lib/orders/stages";
import { stepCompletionTimes } from "@/lib/orders/staff-views";
import { dealerTrackerSteps, trackerStepSecondary } from "@/lib/orders/state-machine";
import { scheduleBookingResume } from "@/lib/orders/internal-order-actions";
import { scheduleOdooNoteDrain } from "@/lib/orders/odoo-notes";
import { bookingRunning } from "@/lib/orders/booking-lock";
import { StaffOrderDetailGrid } from "@/components/staff/staff-order-bottom-row";
import { StaffOrderActions, type StaffWaitingPayment } from "@/components/staff/staff-order-actions";
import { OrderAmendmentPanel } from "@/components/staff/order-amendment-panel";
import { OrderTransportPanel } from "@/components/orders/order-transport";
import { transportFromOrder } from "@/lib/orders/transport";
import { OrderLiveRefresh } from "@/components/orders/order-live-refresh";
import { stationDisplayName } from "@/lib/stations/display";
import {
  isOrderAmendableStatus,
  amendmentBlockedReason,
  listAmendmentWarehouses,
  resolveOrderWarehouseKey,
} from "@/lib/orders/amendment";
import {
  computeOrderSettlement,
  unavailableExternalCredit,
  verifiedExternalCredit,
} from "@/lib/orders/financial-settlement";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import { resolveOdooPartnerId } from "@/lib/dealers/registry";
import { compareDriverRecords } from "@/lib/orders/transport";
import { parseBookingBlocker } from "@/lib/orders/booking-blocker";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/order-amendment.css";

/** Book order / auto-resume may call Odoo fulfill; keep above the platform default 60s. */
export const maxDuration = 300;

const when = (at: Date | null | undefined, withTime = true) =>
  at
    ? at.toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
        timeZone: "Africa/Nairobi",
      })
    : null;

/** "2 Nov, 15:01" — short enough for tracker columns. */
/** The Odoo line on a waiting payment in the Confirm Payment card. */
function odooLine(
  payment: {
    method: string;
    odooState: string | null;
    odooError: string | null;
    odooPaymentId: number | null;
    bankAccountNumber: string | null;
  },
  odooOn: boolean,
  bank: string | undefined
) {
  if (payment.odooError) return `Odoo: ${payment.odooError}`;
  if (payment.method === "MPESA_CODE") return "Already posted in Odoo (M-PESA). Confirming links it, no new entry.";
  if (!odooOn) return "Odoo payments are off: Accounts records this in Odoo.";
  if (!payment.bankAccountNumber) return "Sent before Odoo payments: confirming is portal-only.";
  if (payment.odooPaymentId == null) return "Sent while Odoo payments were off: confirming is portal-only.";
  if (payment.odooState === "draft") return `Draft created in Odoo · ${bank ?? "bank"} journal · Manual`;
  return "Not in Odoo yet.";
}

const shortWhen = (at: Date | null | undefined) =>
  at
    ? at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })
    : null;

export default async function StaffOrderDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paymentConfirmed?: string; amount?: string; odoo?: string; booked?: string }>;
}) {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "view")) redirect("/intelligence/retail");
  const mayAct = canUser(session.user, "orders", "act");

  const { id } = await params;
  const confirmedNotice = await searchParams;
  const order = await prisma.dealerOrder.findUnique({
    where: { id },
    include: {
      dealerOrganization: {
        select: {
          name: true,
          odooPartnerId: true,
          users: { where: { status: "ACTIVE" }, select: { email: true }, take: 1 },
        },
      },
      station: { select: { name: true, tradingName: true, odooPartnerId: true, code: true } },
      depot: { select: { name: true, code: true } },
      createdBy: { select: { email: true } },
      lines: true,
      transports: { orderBy: { position: "asc" } },
      proforma: true,
      payments: { orderBy: { createdAt: "desc" } },
      documents: { orderBy: { createdAt: "desc" } },
      amendments: { orderBy: { createdAt: "desc" }, take: 20 },
      history: { orderBy: { createdAt: "desc" }, include: { actor: { select: { firstName: true, lastName: true } } } },
    },
  });
  if (!order) notFound();

  let externalCredit = unavailableExternalCredit();
  let odooApprovalStatus: string | null = null;
  const odoo = getOdooClient();
  try {
    const partnerId = resolveOdooPartnerId(order.station.odooPartnerId, order.dealerOrganization.odooPartnerId);
    if (odoo.mode === "live" && partnerId) {
      const credit = await odoo.getPartnerPrepaymentCredit(partnerId);
      if (credit) {
        externalCredit = verifiedExternalCredit({
          prepaymentAvailable: credit.prepaymentAvailable,
          prepaymentReserved: credit.prepaymentReserved,
          verifiedAt: credit.verifiedAt,
        });
      }
    } else if (odoo.mode === "mock") {
      externalCredit = verifiedExternalCredit({
        prepaymentAvailable: "0.00",
        prepaymentReserved: "0.00",
        verifiedAt: new Date().toISOString(),
      });
    }
  } catch {
    externalCredit = unavailableExternalCredit("Odoo credit verification failed.");
  }
  if (order.odooQuotationId && odoo.mode === "live") {
    try {
      const q = await odoo.getQuotation(order.odooQuotationId);
      odooApprovalStatus = q?.approvalStatus ?? null;
    } catch {
      odooApprovalStatus = null;
    }
  } else if (odoo.mode === "mock" && order.odooQuotationId) {
    odooApprovalStatus = "draft";
  }
  const { getCommittedAllocationCents } = await import("@/lib/credit/allocations");
  const allocatedCreditCents = await getCommittedAllocationCents(order.id);
  const settlement = computeOrderSettlement({
    pfiAmount: order.proforma?.amount ?? order.amountDue,
    payments: order.payments,
    allocatedCreditCents,
    additionalCreditCents:
      externalCredit.status === "verified" && externalCredit.prepaymentAvailable
        ? toCents(externalCredit.prepaymentAvailable) ?? 0
        : 0,
    externalCredit,
  });

  const amendBlocked = amendmentBlockedReason({
    status: order.status,
    hasQuotation: Boolean(order.odooQuotationId),
    odooApprovalStatus,
  });
  /** Show Edit Order whenever the order lifecycle allows it (mockup). Odoo approval blocks confirm, not the button. */
  const showEditOrder = isOrderAmendableStatus(order.status);
  const canAmend = showEditOrder && !amendBlocked;
  let drivers: Array<{
    id: number;
    driverName: string;
    driverNo: string;
    driverEpra: string | null;
    truckPlate: string | null;
    capacityLitres: number;
  }> = [];
  if (mayAct && showEditOrder) {
    try {
      const catalog = await odoo.listDriverRecords();
      drivers = [...catalog].sort(compareDriverRecords).map((d) => ({
        id: d.id,
        driverName: d.driverName,
        driverNo: d.driverNo,
        driverEpra: d.driverEpra,
        truckPlate: d.truckPlate,
        capacityLitres: d.capacityLitres,
      }));
    } catch {
      drivers = order.transports.map((t) => ({
        id: t.odooDriverRecordId,
        driverName: t.driverName,
        driverNo: t.driverNo,
        driverEpra: t.driverEpra,
        truckPlate: t.truckPlate,
        capacityLitres: t.capacityLitres,
      }));
    }
  }
  const originalPms = order.lines.find((l) => l.product === "PMS")?.quantityLitres ?? 0;
  const originalAgo = order.lines.find((l) => l.product === "AGO")?.quantityLitres ?? 0;

  const tracker = dealerTrackerSteps(order.status);
  const stepTimes = stepCompletionTimes(order.history);
  const currentStep = tracker.steps.findIndex((s) => s.state === "active" || s.state === "attention");
  const stageNumber = currentStep === -1 ? tracker.steps.length : currentStep + 1;
  const hodApprovalOutstanding = parseBookingBlocker(order.fulfillmentError)?.kind === "hod";
  const litres = order.lines.reduce((sum, line) => sum + line.quantityLitres, 0);
  const byProduct = order.lines.map((line) => `${line.quantityLitres.toLocaleString("en-US")} L ${line.product}`).join(" · ");
  const totals = paymentTotals(order.proforma?.amount ?? order.amountDue, order.payments);
  const outstanding = totals.balanceCents == null ? "—" : formatKes(centsToAmount(totals.balanceCents));
  const openPayments = order.payments
    .filter((p) => p.status === "SUBMITTED" || p.status === "VERIFICATION")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const odooPayments = odooPaymentsEnabled();
  const contactEmail = order.createdBy.email || order.dealerOrganization.users[0]?.email || null;
  const stationName = stationDisplayName(order.station);
  // Include KRA_INVOICE_RECEIVED even when docs already exist — status may still need DEPOT_DOCS_RECEIVED.
  const bookingReady = ["PAYMENT_CONFIRMED", "ORDER_BOOKED", "WAITING_KRA_INVOICE", "KRA_INVOICE_RECEIVED"].includes(
    order.status
  );
  const bookingStartedLabel = bookingRunning(order.bookingStartedAt)
    ? order.bookingStartedAt!.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Nairobi" })
    : null;
  const depotNoteStatuses = ["DEPOT_DOCS_RECEIVED", "RELEASED_TO_DEPOT", "LOADING", "LOADED", "DISPATCHED", "IN_TRANSIT"];
  const actorName = (actor: { firstName: string | null; lastName: string | null } | null) =>
    actor ? [actor.firstName, actor.lastName].filter(Boolean).join(" ") || "Staff" : "System";

  // Safety net if a prior confirm/book was cut off; Confirm & Receipt schedules booking via after().
  if (mayAct && (bookingReady || order.status === "AWAITING_PAYMENT")) {
    scheduleBookingResume(order.id, session.user.id);
  }
  // Odoo notes waiting on an earlier Odoo problem get another try (only notes already due).
  scheduleOdooNoteDrain();

  return (
    <div className="so">
      <OrderLiveRefresh orderId={order.id} />
      <header className="so-hero" aria-label="Order details hero">
        <div className="so-hero__text">
          <div className="so-hero__crumbs">
            <Link href="/intelligence/retail/orders">Orders</Link> › Order Details
          </div>
          <div className="so-hero__title-row">
            <h1>{order.reference}</h1>
            <span className={`so-pill so-pill--${stageOf(order.status)}`}>{statusLabel(order.status)}</span>
          </div>
          <div className="so-hero__meta">
            <span><Building2 size={14} /> {order.dealerOrganization.name}</span>
            <span><MapPin size={14} /> {stationName}</span>
            <span><Calendar size={14} /> Order date: {when(order.createdAt)}</span>
          </div>
        </div>
      </header>

      <div className="so-wrap">
        <div className="sod-layout">
          {confirmedNotice.paymentConfirmed === "odoo" || confirmedNotice.paymentConfirmed === "portal" ? (
            <p className="spr-notice" role="status">
              {confirmedNotice.paymentConfirmed === "odoo"
                ? `Payment receipted${confirmedNotice.amount ? ` · ${confirmedNotice.amount}` : ""}${confirmedNotice.odoo ? ` · Odoo payment ${confirmedNotice.odoo}` : ""}. Outstanding ${outstanding}.${confirmedNotice.booked === "1" ? " Order booked · loading order and sales order are with the depot." : ""}`
                : `Payment confirmed in Trinity${confirmedNotice.amount ? ` · ${confirmedNotice.amount}` : ""}. Automatic receipting is off, so this was not posted to Odoo. Outstanding ${outstanding}.`}
            </p>
          ) : null}
          <div className="sod-top">
            <section className="so-card sod-track-card">
              <div className="so-card__head">
                <span className="so-ico"><Truck size={15} strokeWidth={1.75} /></span>
                <span id="tracking">Order Tracking</span>
                <span className="so-spacer sod-stagebadge">
                  {tracker.stopped ? "Stopped" : `Stage ${Math.min(stageNumber, tracker.steps.length)} of ${tracker.steps.length}`}
                </span>
              </div>
              {tracker.stopped ? <div className="so-track__stopped">{tracker.stopped}</div> : null}
              <ol
                className={`so-progress so-progress--detail${tracker.stopped ? " is-stopped" : ""}`}
                aria-label="Order progress"
              >
                {tracker.steps.map((step, index) => {
                  const next = tracker.steps[index + 1];
                  const connectorClass =
                    step.state === "done"
                      ? next && next.state !== "done"
                        ? "is-active"
                        : "is-done"
                      : "";
                  const isCurrent = step.state === "active" || step.state === "attention";
                  const note =
                    step.state === "done"
                      ? shortWhen(stepTimes[index]) ?? "Done"
                      : isCurrent && step.key === "booked" && hodApprovalOutstanding
                        ? "Awaiting HOD approval"
                        : trackerStepSecondary(step);
                  return (
                    <li
                      key={step.key}
                      className={`so-progress__step is-${step.state}`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      <div className="so-progress__rail">
                        <div className="so-progress__node">
                          <span className="so-progress__dot">
                            {step.state === "done" ? (
                              <Check size={14} strokeWidth={3} />
                            ) : step.state === "attention" ? (
                              "!"
                            ) : (
                              index + 1
                            )}
                          </span>
                          <span className="so-progress__label">{step.label}</span>
                          <small className="so-progress__note">{note}</small>
                        </div>
                        {index < tracker.steps.length - 1 ? (
                          <span className={`so-progress__line ${connectorClass}`} aria-hidden />
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="so-card sod-actions-card">
              <div className="so-card__head"><span className="so-ico"><Zap size={15} strokeWidth={1.75} /></span> Staff Actions</div>
              <StaffOrderActions
                orderId={order.id}
                mayAct={mayAct}
                waiting={openPayments.map((payment): StaffWaitingPayment => {
                  const account = bankAccountByNumber(payment.bankAccountNumber);
                  const manual = payment.method !== "MPESA_CODE";
                  return {
                    id: payment.id,
                    amountLabel: formatKes(payment.amount),
                    methodLabel: manual ? "Manual" : "M-PESA",
                    methodKind: manual ? "manual" : "mpesa",
                    accountLabel: manual ? "Account" : "M-PESA code",
                    accountValue: manual
                      ? account
                        ? account.bank.split(" ")[0]
                        : "Not recorded"
                      : payment.mpesaCode || "Not recorded",
                    accountNumber: manual && account ? account.accountNumber : null,
                    refLabel: manual ? "Bank ref" : "Paid by",
                    refValue: manual ? payment.bankReference || "Not provided" : payment.mpesaPayer || "Not recorded",
                    sentLabel: when(payment.createdAt) ?? "Not recorded",
                    dealerNote: payment.note,
                    odooText: odooLine(payment, odooPayments, account?.bank),
                    odooError: Boolean(payment.odooError),
                    canRetryOdoo: Boolean(payment.odooError && payment.method === "MANUAL" && payment.odooPaymentId == null),
                  };
                })}
                showPaymentPlaceholder={
                  mayAct && !tracker.stopped && stageNumber <= 3 && order.status !== "PAYMENT_CONFIRMED" && openPayments.length === 0
                }
                showLockedBook={mayAct && !tracker.stopped && stageNumber <= 3}
                bookingReady={mayAct && bookingReady}
                bookingError={order.fulfillmentError}
                bookingStartedLabel={bookingStartedLabel}
                showSync={mayAct && (order.status === "ODOO_SYNC_FAILED" || order.status === "ODOO_SYNC_PENDING")}
                syncError={order.odooSyncError}
                pfiAction={
                  mayAct && (order.status === "QUOTATION_READY" || order.status === "PFI_PENDING" || order.status === "PFI_ISSUED")
                    ? order.status === "PFI_ISSUED"
                      ? "finish"
                      : "generate"
                    : null
                }
                showDepotNote={mayAct && depotNoteStatuses.includes(order.status)}
                editOrder={
                  mayAct && showEditOrder ? (
                    <OrderAmendmentPanel
                      orderId={order.id}
                      orderReference={order.reference}
                      dealerName={order.dealerOrganization.name}
                      stationName={stationName}
                      orderDateLabel={when(order.createdAt) ?? ""}
                      statusLabel={statusLabel(order.status)}
                      version={order.version}
                      mayAct={mayAct}
                      canAmend={canAmend}
                      amendBlockedReason={amendBlocked}
                      originalPms={originalPms}
                      originalAgo={originalAgo}
                      originalTotal={order.proforma?.amount ?? order.amountDue}
                      originalDriverId={order.transports[0]?.odooDriverRecordId ?? null}
                      drivers={drivers}
                      warehouses={listAmendmentWarehouses()}
                      currentWarehouseKey={
                        resolveOrderWarehouseKey({
                          depotCode: order.depot?.code,
                          stationCode: order.station.code,
                        }) ?? listAmendmentWarehouses()[0]?.key ?? "KPC_NAKURU"
                      }
                      actorLabel={
                        [session.user.firstName, session.user.lastName].filter(Boolean).join(" ") ||
                        session.user.email ||
                        "Staff"
                      }
                      receiptedCents={settlement.receiptedCents}
                      receiptedLabel={settlement.receipted}
                      unitPricePms={order.lines.find((l) => l.product === "PMS")?.unitPriceExVat ?? null}
                      unitPriceAgo={order.lines.find((l) => l.product === "AGO")?.unitPriceExVat ?? null}
                    />
                  ) : null
                }
              />
            </section>
          </div>

          <StaffOrderDetailGrid
            main={
              <>
                <div className="sod-row2">
                  <section className="so-card sod-details-card">
                    <div className="so-card__head"><span className="so-ico"><ClipboardList size={15} /></span> Order Details</div>
                    <div className="sod-fuel">
                      <span className="so-ico" style={{ width: 40, height: 40 }}><Fuel size={20} /></span>
                      <div>
                        <div className="so-cell-sub">Fuel Ordered</div>
                        <div className="sod-fuel__litres">{litres.toLocaleString("en-US")} L</div>
                        <div className="sod-fuel__split">{byProduct || "No fuel lines"}</div>
                      </div>
                    </div>
                    <dl className="sod-kv">
                      <div><dt>Order date</dt><dd>{when(order.createdAt)}</dd></div>
                      <div><dt>Requested delivery</dt><dd>{when(order.requestedDeliveryDate, false) ?? "Not provided"}</dd></div>
                    </dl>
                  </section>

                  <section className="so-card sod-party-card">
                    <div className="so-card__head"><span className="so-ico"><Building2 size={15} /></span> Dealer &amp; Station Details</div>
                    <dl className="sod-kv sod-kv--roomy">
                      <div><dt>Dealer</dt><dd>{order.dealerOrganization.name}</dd></div>
                      <div><dt>Station</dt><dd>{stationName}</dd></div>
                      <div><dt>Email</dt><dd>{contactEmail || "Not provided"}</dd></div>
                      <div><dt>Depot</dt><dd>{order.depot?.name ?? "Not assigned"}</dd></div>
                      {order.truckRegistration ? <div><dt>Truck</dt><dd>{order.truckRegistration}</dd></div> : null}
                      {order.driverName ? <div><dt>Driver</dt><dd>{order.driverName}</dd></div> : null}
                    </dl>
                  </section>
                </div>

                <section className="so-card">
                  <div className="so-card__head"><span className="so-ico"><Truck size={15} /></span> Transportation</div>
                  <OrderTransportPanel lines={order.transports.map(transportFromOrder)} />
                </section>

                <section className="so-card sod-pay-card" id="payment">
                  <div className="so-card__head"><span className="so-ico"><Layers size={15} /></span> Payment Summary</div>
                  <div className="sod-summary sod-summary--row" role="group" aria-label="Payment summary figures">
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Order Total (PFI)</div>
                      <div className="sod-summary__value">{formatKes(settlement.pfiValue)}</div>
                    </div>
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Receipted Payments</div>
                      <div className="sod-summary__value">{formatKes(settlement.receipted)}</div>
                    </div>
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Pending Verification</div>
                      <div className="sod-summary__value">{formatKes(settlement.pending)}</div>
                    </div>
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Available Credit</div>
                      <div className="sod-summary__value">
                        {settlement.externalCredit.status === "verified"
                          ? formatKes(settlement.externalCredit.prepaymentAvailable)
                          : "Unable to verify"}
                      </div>
                    </div>
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Total Eligible Funds</div>
                      <div className="sod-summary__value">{formatKes(settlement.eligibleSettlement)}</div>
                    </div>
                    <div className="sod-summary__cell">
                      <div className="sod-summary__label">Funding Shortfall</div>
                      <div className="sod-summary__value">{formatKes(settlement.outstanding)}</div>
                    </div>
                  </div>
                  {!settlement.financiallyEligibleForBooking ? (
                    <p className="sod-pay-hint">
                      <span className="sod-pay-hint__ico" aria-hidden>
                        <Info size={14} strokeWidth={2.4} />
                      </span>
                      <span className="sod-pay-hint__body">
                        <strong>Not Eligible for Booking</strong>
                        <span>
                          Awaiting sufficient receipted payments and/or customer credit to cover the full order value.
                        </span>
                      </span>
                    </p>
                  ) : order.fulfillmentError ? (
                    (() => {
                      const blocker = parseBookingBlocker(order.fulfillmentError);
                      if (blocker?.kind === "hod") {
                        return (
                          <p className="sod-pay-hint">
                            <span className="sod-pay-hint__ico" aria-hidden>
                              <Info size={14} strokeWidth={2.4} />
                            </span>
                            <span className="sod-pay-hint__body">
                              <strong>{blocker.title}</strong>
                              <span>
                                {blocker.quotation
                                  ? `${blocker.quotation} is still “${blocker.status}”. Approve in Odoo, then retry booking in Staff Actions.`
                                  : blocker.detail}
                              </span>
                            </span>
                          </p>
                        );
                      }
                      return (
                        <p className="sod-pay-hint">
                          <span className="sod-pay-hint__ico" aria-hidden>
                            <Info size={14} strokeWidth={2.4} />
                          </span>
                          <span className="sod-pay-hint__body">
                            <strong>{blocker?.title ?? "Booking issue"}</strong>
                            <span>{blocker?.detail ?? order.fulfillmentError}</span>
                          </span>
                        </p>
                      );
                    })()
                  ) : (
                    <p className="sod-pay-hint sod-pay-hint--ok">
                      <span className="sod-pay-hint__ico" aria-hidden>
                        <Info size={14} strokeWidth={2.4} />
                      </span>
                      <span className="sod-pay-hint__body">
                        <strong>Financially funded.</strong>
                        <span> Booking proceeds only after quotation approval and operational checks.</span>
                      </span>
                    </p>
                  )}
                </section>

                <section className="so-card">
                  <div className="so-card__head">
                    <span className="so-ico">
                      <ClipboardList size={15} />
                    </span>{" "}
                    Order Amendment History
                  </div>
                  {order.amendments.length === 0 ? (
                    <p className="so-preview__hint">No amendments recorded.</p>
                  ) : (
                    <div className="oam-history">
                      <table>
                        <thead>
                          <tr>
                            <th>Reference</th>
                            <th>When</th>
                            <th>Reason</th>
                            <th>PMS</th>
                            <th>AGO</th>
                            <th>Value</th>
                            <th>Outcome</th>
                          </tr>
                        </thead>
                        <tbody>
                          {order.amendments.map((amd) => {
                            const before = JSON.parse(amd.beforeJson) as { pms?: number; ago?: number; total?: string };
                            const after = JSON.parse(amd.afterJson) as { pms?: number; ago?: number; total?: string };
                            return (
                              <tr key={amd.id}>
                                <td>{amd.reference}</td>
                                <td>{when(amd.createdAt)}</td>
                                <td>{amd.reason}</td>
                                <td>
                                  {(before.pms ?? 0).toLocaleString()} → {(after.pms ?? 0).toLocaleString()} L
                                </td>
                                <td>
                                  {(before.ago ?? 0).toLocaleString()} → {(after.ago ?? 0).toLocaleString()} L
                                </td>
                                <td>
                                  {formatKes(before.total ?? null)} → {formatKes(after.total ?? null)}
                                </td>
                                <td>{amd.financialOutcome ?? amd.bookingOutcome ?? "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            }
            side={
              <>
                <section className="so-card sod-docs-card">
                  <div className="so-card__head"><span className="so-ico"><FileText size={15} /></span> Documents</div>
                  <div className="sod-docs">
                    <div className="sod-doc">
                      <span className="so-ico"><FileText size={14} /></span>
                      <div>
                        <div className="sod-doc__name">Sales quotation</div>
                        <div className="sod-doc__sub">{order.odooQuotationNumber ? `${order.odooQuotationNumber} · in Odoo` : "Not created yet"}</div>
                      </div>
                      {order.odooQuotationNumber ? <span className="so-pill so-pill--complete" style={{ marginLeft: "auto" }}>Ready</span> : null}
                    </div>
                    <div className="sod-doc">
                      <span className="so-ico"><FileText size={14} /></span>
                      <div>
                        <div className="sod-doc__name">Pro Forma Invoice (PFI)</div>
                        <div className="sod-doc__sub">{order.proforma ? `${order.proforma.number} · issued ${when(order.proforma.issuedAt, false)}` : "Not issued yet"}</div>
                      </div>
                      {order.proforma ? (
                        <a className="sod-doc__act" href={`/api/orders/${order.id}/pfi`} target="_blank" rel="noopener">View PFI ↗</a>
                      ) : null}
                    </div>
                    {order.payments.map((payment) => (
                      <div className="sod-doc" key={payment.id}>
                        <span className="so-ico"><Landmark size={14} /></span>
                        <div>
                          <div className="sod-doc__name">Payment record · {formatKes(payment.amount)}</div>
                          <div className="sod-doc__sub">
                            {statusLabel(payment.status)} · {when(payment.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                    {order.documents.map((doc) => (
                      <div className="sod-doc" key={doc.id}>
                        <span className="so-ico"><FileText size={14} /></span>
                        <div>
                          <div className="sod-doc__name">{doc.fileName}</div>
                          <div className="sod-doc__sub">{doc.kind} · {when(doc.createdAt)}</div>
                        </div>
                        <a className="sod-doc__act" href={`/api/orders/${order.id}/documents/${doc.kind}`} target="_blank" rel="noopener">
                          View ↗
                        </a>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="so-card sod-activity-card">
                  <div className="so-card__head"><span className="so-ico"><Calendar size={15} /></span> Order Activity</div>
                  <div className="sod-activity">
                    {order.history.map((event) => (
                      <div className="sod-event" key={event.id}>
                        <span className={`sod-event__dot${event.actorId ? "" : " sod-event__dot--note"}`} />
                        <div>
                          <div className="sod-event__title">{event.note || `${statusLabel(event.toStatus)}`}</div>
                          <div className="sod-event__meta">
                            {statusLabel(event.toStatus)} · {when(event.createdAt)} · by {actorName(event.actor)}
                          </div>
                        </div>
                      </div>
                    ))}
                    {order.history.length === 0 ? <p className="so-preview__hint">No activity recorded yet.</p> : null}
                  </div>
                </section>
              </>
            }
          />
        </div>
      </div>
    </div>
  );
}
