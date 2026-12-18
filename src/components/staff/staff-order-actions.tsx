import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Landmark, Lock, RefreshCw, ShieldAlert, Truck } from "lucide-react";
import { internalOrderAction } from "@/lib/orders/actions";
import { parseBookingBlocker } from "@/lib/orders/booking-blocker";
import { PendingSubmit } from "@/components/staff/pending-submit";
import "@/app/intelligence/retail/staff-payment-confirm.css";

export type StaffWaitingPayment = {
  id: string;
  amountLabel: string;
  methodLabel: string;
  methodKind: "manual" | "mpesa";
  accountLabel: string;
  accountValue: string;
  accountNumber: string | null;
  refLabel: string;
  refValue: string;
  sentLabel: string;
  dealerNote: string | null;
  odooText: string;
  odooError: boolean;
  canRetryOdoo: boolean;
};

export type StaffOrderActionsProps = {
  orderId: string;
  mayAct: boolean;
  waiting: StaffWaitingPayment[];
  showPaymentPlaceholder: boolean;
  showLockedBook: boolean;
  bookingReady: boolean;
  bookingError: string | null;
  /** Kenya time a booking run started, while it may still be running; hides the Book order button. */
  bookingStartedLabel: string | null;
  showSync: boolean;
  syncError: string | null;
  pfiAction: "generate" | "finish" | null;
  showDepotNote: boolean;
  /** Mockup 01 — Edit Order action (client panel). */
  editOrder?: ReactNode;
};

export function StaffOrderActions({
  orderId,
  mayAct,
  waiting,
  showPaymentPlaceholder,
  showLockedBook,
  bookingReady,
  bookingError,
  bookingStartedLabel,
  showSync,
  syncError,
  pfiAction,
  showDepotNote,
  editOrder,
}: StaffOrderActionsProps) {
  const bookingBlocker = parseBookingBlocker(bookingError);

  return (
    <div className="sod-actions">
      {!mayAct ? <p className="so-preview__hint">Your role can view this order but not act on it.</p> : null}

      {editOrder}

      {showSync ? (
        <div className="sod-action sod-action--ready">
          <div className="sod-action__lead">
            <span className="sod-action__ico" aria-hidden>
              <RefreshCw size={16} strokeWidth={1.75} />
            </span>
            <span className="sod-action__copy">
              <span className="sod-action__title">Retry Odoo sync</span>
              {syncError ? <span className="sod-action__sub">Last attempt: {syncError}</span> : null}
            </span>
          </div>
          <form action={internalOrderAction}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="action" value="retry-sync" />
            <PendingSubmit className="so-btn so-btn--gold" pendingLabel="Syncing…">
              Retry sync
            </PendingSubmit>
          </form>
        </div>
      ) : null}

      {pfiAction ? (
        <div className="sod-action sod-action--ready">
          <div className="sod-action__lead">
            <span className="sod-action__ico" aria-hidden>
              <FileText size={16} strokeWidth={1.75} />
            </span>
            <span className="sod-action__copy">
              <span className="sod-action__title">{pfiAction === "finish" ? "Finish PFI" : "Generate PFI"}</span>
              <span className="sod-action__sub">Issue the pro forma invoice so the dealer can pay.</span>
            </span>
          </div>
          <form action={internalOrderAction}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="action" value="generate-pfi" />
            <PendingSubmit className="so-btn so-btn--gold" pendingLabel="Generating PFI…">
              {pfiAction === "finish" ? "Finish PFI" : "Generate PFI"}
            </PendingSubmit>
          </form>
        </div>
      ) : null}

      {waiting.length > 0 ? (
        <article className="sod-paycard">
          <div className="sod-paycard__head">
            <span className="sod-paycard__mark" aria-hidden>
              <Landmark size={16} strokeWidth={1.75} />
            </span>
            <div className="sod-paycard__intro">
              <h3 className="sod-paycard__title">Confirm Payment</h3>
              <p className="sod-paycard__sub">Check the payment before confirming and receipting to accounts.</p>
            </div>
            <span className="sod-paycard__count">{waiting.length} waiting</span>
          </div>
          {waiting.map((payment) => (
            <div className="sod-paycard__item" key={payment.id}>
              <div className="sod-paycard__row">
                <span className="sod-paycard__amount">{payment.amountLabel}</span>
                <span className={`sod-paycard__method${payment.methodKind === "mpesa" ? " is-mpesa" : ""}`}>
                  {payment.methodLabel}
                </span>
                <Link
                  href={`/intelligence/retail/orders/${orderId}/payment?payment=${payment.id}`}
                  className="sod-paycard__review"
                  aria-label={payment.amountLabel ? `Review payment of ${payment.amountLabel}` : "Review payment"}
                >
                  Review payment
                  <ArrowRight size={14} strokeWidth={2.4} aria-hidden />
                </Link>
              </div>
              <dl className="sod-paycard__facts">
                <div className="sod-paycard__fact">
                  <dt>{payment.accountLabel}</dt>
                  <dd>
                    {payment.accountValue}
                    {payment.accountNumber ? <span className="sod-paycard__num">{payment.accountNumber}</span> : null}
                  </dd>
                </div>
                <div className="sod-paycard__fact">
                  <dt>{payment.refLabel}</dt>
                  <dd>{payment.refValue}</dd>
                </div>
                <div className="sod-paycard__fact">
                  <dt>Sent</dt>
                  <dd>{payment.sentLabel}</dd>
                </div>
              </dl>
              {payment.odooError ? <p className="sod-paycard__alert">{payment.odooText}</p> : null}
            </div>
          ))}
        </article>
      ) : null}

      {showPaymentPlaceholder ? (
        <a href="#payment" className="sod-action sod-action--ready sod-action--link">
          <span className="sod-action__ico" aria-hidden>
            <Landmark size={16} strokeWidth={1.75} />
          </span>
          <span className="sod-action__copy">
            <span className="sod-action__title">Confirm Payment</span>
            <span className="sod-action__sub">
              Available once the dealer submits payment details. See this order&apos;s payment summary.
            </span>
          </span>
          <span className="sod-action__go" aria-hidden>
            <ArrowRight size={14} strokeWidth={2.4} />
          </span>
        </a>
      ) : null}

      {bookingReady ? (
        <div
          className={`sod-action sod-action--ready sod-action--release${
            bookingBlocker?.kind === "hod" ? " sod-action--gated" : ""
          }`}
        >
          <div className="sod-action__lead">
            <span className="sod-action__ico" aria-hidden>
              <Truck size={15} strokeWidth={1.75} />
            </span>
            <span className="sod-action__copy">
              <span className="sod-action__title">Book order</span>
            </span>
          </div>
          {bookingStartedLabel ? (
            <p className="sod-action__running" role="status">
              <strong>Booking in Odoo…</strong>
              <span>Started {bookingStartedLabel}. Refresh in a minute.</span>
            </p>
          ) : (
            <>
              {bookingBlocker?.kind === "hod" ? (
                <aside className="sod-book-gate" role="status">
                  <span className="sod-book-gate__mark" aria-hidden>
                    <ShieldAlert size={13} strokeWidth={2.2} />
                  </span>
                  <div className="sod-book-gate__body">
                    <div className="sod-book-gate__topline">
                      <strong className="sod-book-gate__title">HOD approval required</strong>
                      {bookingBlocker.quotation ? (
                        <span className="sod-book-gate__meta">
                          {bookingBlocker.quotation}
                          <span aria-hidden>·</span>
                          <span className="sod-book-gate__status">{bookingBlocker.status || "draft"}</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="sod-book-gate__detail">
                      Approve the quotation in Odoo, then retry booking. Receipted funds are retained.
                    </p>
                  </div>
                </aside>
              ) : bookingBlocker ? (
                <aside className="sod-book-gate sod-book-gate--error" role="alert">
                  <span className="sod-book-gate__mark" aria-hidden>
                    <ShieldAlert size={13} strokeWidth={2.2} />
                  </span>
                  <div className="sod-book-gate__body">
                    <strong className="sod-book-gate__title">{bookingBlocker.title}</strong>
                    <p className="sod-book-gate__detail">{bookingBlocker.detail}</p>
                  </div>
                </aside>
              ) : null}
              <form action={internalOrderAction}>
                <input type="hidden" name="orderId" value={orderId} />
                <input type="hidden" name="action" value="continue-booking" />
                <PendingSubmit
                  className={`so-btn so-btn--compact ${bookingBlocker ? "so-btn--gold" : "so-btn--blue"}`}
                  pendingLabel="Booking in Odoo…"
                >
                  {bookingBlocker ? "Retry booking" : "Book order"}
                </PendingSubmit>
              </form>
            </>
          )}
        </div>
      ) : null}

      {showLockedBook ? (
        <Link href="/intelligence/retail/orders?stage=payment-confirmed" className="sod-action sod-action--locked sod-action--link">
          <span className="sod-action__ico" aria-hidden>
            <Truck size={16} strokeWidth={1.75} />
          </span>
          <span className="sod-action__copy">
            <span className="sod-action__title">Book order</span>
            <span className="sod-action__sub">
              Available once payment clears the order.
              <br />
              Booking sends the invoice to KRA.
            </span>
          </span>
          <span className="sod-action__go" aria-hidden>
            <Lock size={13} strokeWidth={2.2} />
          </span>
        </Link>
      ) : null}

      {showDepotNote ? (
        <p className="so-preview__hint">
          This order is with the depot — loading, dispatch and delivery are recorded on the Depot Portal.
        </p>
      ) : null}
    </div>
  );
}
