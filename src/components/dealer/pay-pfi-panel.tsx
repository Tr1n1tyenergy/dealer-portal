"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  startTransition,
  useActionState,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import { keepNumeric, onGroupedInput, sanitizeNumericText } from "@/lib/forms/numeric-text";
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Check,
  ChevronUp,
  Clock,
  Coins,
  ExternalLink,
  FileText,
  Layers,
  Shield,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { advancePaymentAction } from "@/lib/orders/advance-actions";
import { checkMpesaCodeAction, paymentAction } from "@/lib/orders/actions";
import { MPESA_MAX_PER_PAYMENT, MPESA_PAYBILL, PFI_BANK_ACCOUNTS, PFI_COMPANY } from "@/lib/company/pfi-settings";
import { formatMoney } from "@/lib/orders/pfi-totals";
import { parseSafaricomPhone, toCents } from "@/lib/orders/payments";
import "./pay-pfi-panel.css";

export type PayPfiPanelProps = {
  orderId: string;
  orderReference: string;
  pfiNumber: string | null;
  stationName: string;
  organizationName: string;
  /** Full PFI total incl. VAT ("1234.50") — always the primary amount in the modal. */
  totalAmount: string;
  paidAmount: string;
  waitingAmount: string;
  /** Outstanding after confirmed + waiting (+ committed credit). Seed for amount paid; not the hero. */
  balance: string;
  subtotal: string | null;
  vatAmount: string | null;
  vatRate: string | null;
  /** Dealer available customer credit (display only; never auto-subtracts from amount). */
  availableCreditLabel?: string | null;
  availableCreditStatus?: string | null;
  availableCreditKnown?: boolean;
  /** `inline` sits in hero action rows; `bar` is a left-aligned strip under the shell header. */
  variant?: "inline" | "bar";
  mode?: "order" | "advance";
};

type BankAccount = (typeof PFI_BANK_ACCOUNTS)[number];

function bankShortName(bank: BankAccount) {
  if (bank.bank.toUpperCase().includes("KCB")) return "KCB";
  if (bank.bank.toUpperCase().includes("EQUITY")) return "EQUITY";
  return bank.bank.split(" ")[0] ?? "Bank";
}

function bankLogoClass(bank: BankAccount) {
  if (bank.bank.toUpperCase().includes("KCB")) return "is-kcb";
  if (bank.bank.toUpperCase().includes("EQUITY")) return "is-equity";
  return "is-generic";
}

/** Pulsating Pay CTA + Pay PFI modal (existing paymentAction). */
export function PayPfiPanel(props: PayPfiPanelProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const variant = props.variant ?? "inline";

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  const eligible = Boolean(toCents(props.balance) && PFI_BANK_ACCOUNTS.length > 0);
  const started = (toCents(props.paidAmount) ?? 0) + (toCents(props.waitingAmount) ?? 0) > 0;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <>
      <div className={`pay-cta pay-cta--${variant}`}>
        <button
          ref={triggerRef}
          type="button"
          className={`pay-cta__btn ${open ? "is-open" : ""}`}
          onClick={() => setOpen(true)}
          disabled={!eligible}
          title={eligible ? undefined : "Payment is not available for this order yet"}
        >
          {started ? "Pay balance" : "Pay for this PFI"}
          <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
        </button>
      </div>

      {mounted && open
        ? createPortal(
            <PayPfiModal {...props} titleId={titleId} onClose={close} eligible={eligible} />,
            document.body,
          )
        : null}
    </>
  );
}

type Method = "mpesa" | "manual";
type Found = { amount: string; date: string };
type SentPayment = { amount: string; reference: string; destination: string };

const kes = (amount: string) => `KES ${formatMoney(amount)}`;

/* Kept with the markup. A stale pay-pfi-panel.css chunk was still painting the old green tick. */
const PAY_SENT_CSS = `
.pay-modal__dialog:has(.pay-sent) .pay-modal__head { margin-bottom: var(--tri-space-2xs, 0.35rem); }
.pay-sent {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--tri-space-xs, 0.45rem);
  padding: 0.2rem 0.1rem 0.15rem;
}
.pay-sent__badge {
  display: grid;
  place-items: center;
  width: 4.4rem;
  height: 4.4rem;
  margin-bottom: 0.1rem;
  border-radius: 999px;
  background: rgba(255, 204, 0, 0.28);
}
.pay-sent__badge span {
  display: grid;
  place-items: center;
  width: 3.15rem;
  height: 3.15rem;
  border-radius: 999px;
  background: #0a235b;
  color: #ffcc00;
  box-shadow: 0 0.55rem 1.15rem rgba(10, 35, 91, 0.2);
}
.pay-sent h3 {
  margin: 0;
  color: #0a235b;
  font-size: var(--tri-font-lg, 1.25rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
.pay-sent__lead {
  max-width: 26rem;
  margin: 0;
  color: var(--tri-text-muted, #52627a);
  font-size: var(--tri-font-sm, 0.92rem);
  line-height: 1.45;
}
.pay-sent__receipt {
  width: 100%;
  margin: 0.2rem 0 0;
  overflow: hidden;
  border: 1px solid #e3ebf6;
  border-radius: 0.95rem;
  background: #f6f8fc;
  text-align: left;
}
.pay-sent__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.72rem 1rem;
  border-top: 1px solid #e6edf6;
}
.pay-sent__row:first-child { border-top: 0; }
.pay-sent__row span {
  flex: none;
  color: var(--tri-text-faint, #64748b);
  font-size: var(--tri-font-xs, 0.75rem);
  font-weight: 700;
}
.pay-sent__row strong {
  color: #0a235b;
  font-size: var(--tri-font-sm, 0.95rem);
  font-weight: 800;
  text-align: right;
  overflow-wrap: anywhere;
}
.pay-sent__row--amount strong {
  font-size: var(--tri-font-lg, 1.15rem);
  letter-spacing: -0.02em;
}
.pay-sent__wait {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0.15rem 0 0;
  padding: 0.32rem 0.75rem;
  border-radius: 999px;
  background: #fff6cc;
  color: #8a6400;
  font-size: var(--tri-font-xs, 0.75rem);
  font-weight: 800;
}
.pay-sent__done {
  width: 100%;
  margin-top: 0.25rem;
  min-height: 2.75rem;
  border-radius: 12px;
}
`;

function PayPfiModal({
  orderId,
  orderReference,
  pfiNumber,
  stationName,
  organizationName,
  totalAmount,
  paidAmount,
  waitingAmount,
  balance,
  subtotal,
  vatAmount,
  vatRate,
  availableCreditLabel = null,
  availableCreditStatus = null,
  availableCreditKnown = false,
  mode = "order",
  titleId,
  onClose,
  eligible,
}: PayPfiPanelProps & { titleId: string; onClose: () => void; eligible: boolean }) {
  const advance = mode === "advance";
  const dialogRef = useRef<HTMLDivElement>(null);
  const [method, setMethod] = useState<Method>("manual");
  const [bankIndex, setBankIndex] = useState(0);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [state, formAction, pending] = useActionState(advance ? advancePaymentAction : paymentAction, null);
  const [attempted, setAttempted] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  // M-PESA
  const [phone, setPhone] = useState("");
  const balanceCents = toCents(balance) ?? 0;
  /** Genuine overpayment allowed (surplus → customer credit); M-PESA still capped by Safaricom limit. */
  const overpayCapCents = Math.max(balanceCents, balanceCents * 2);
  const mpesaMaxCents = Math.min(Math.max(balanceCents, 1), MPESA_MAX_PER_PAYMENT * 100);
  const [promptAmount, setPromptAmount] = useState(sanitizeNumericText((mpesaMaxCents / 100).toFixed(2), true));
  const [code, setCode] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [sent, setSent] = useState<SentPayment | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const paidCents = toCents(paidAmount) ?? 0;
  const waitingCents = toCents(waitingAmount) ?? 0;
  const totalCents = toCents(totalAmount) ?? 0;
  const pct = (cents: number) => `${totalCents ? Math.min(100, (cents / totalCents) * 100) : 0}%`;
  const vatPct = vatRate && Number.isFinite(Number(vatRate)) ? `${Math.round(Number(vatRate) * 100)}%` : null;
  const hasBreakdown = Boolean(subtotal && vatAmount);
  const done = attempted && !pending && state === null;

  useEffect(() => {
    const root = dialogRef.current;
    const focusable = root?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();
  }, [done]);

  const phoneCheck = phone ? parseSafaricomPhone(phone) : null;
  const promptCents = toCents(promptAmount);
  const promptAmountError =
    promptCents == null || promptCents < 100 || promptCents > mpesaMaxCents
      ? `Enter an amount between KES 1 and ${kes((mpesaMaxCents / 100).toFixed(2))}.`
      : null;

  async function checkCode() {
    setChecking(true);
    setFound(null);
    setCodeError(null);
    const result = await checkMpesaCodeAction(code);
    setChecking(false);
    if (!result.ok) setCodeError(result.error);
    else if ((toCents(result.amount) ?? 0) > overpayCapCents)
      setCodeError(`This payment is far above the outstanding balance of ${kes(balance)}. Contact Trinity.`);
    else setFound({ amount: result.amount, date: result.date });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setClientError(null);
    const data = new FormData(e.currentTarget);
    if (!advance) data.set("orderId", orderId);
    if (advance && method !== "manual") return setClientError("Only a manual bank payment can be submitted.");
    if (method === "mpesa") {
      if (!found) return setClientError("Check your M-PESA code first.");
      data.set("method", "MPESA_CODE");
      data.set("mpesaCode", code);
      setSent({ amount: found.amount, reference: code.trim(), destination: "M-PESA" });
    } else {
      const cents = toCents(String(data.get("amount") || ""));
      const reference = String(data.get("bankReference") || "").trim();
      if (!reference) return setClientError("Enter the bank reference from your bank.");
      if (cents == null || cents <= 0) return setClientError("Enter the amount you paid.");
      if (!advance && cents > overpayCapCents) {
        return setClientError(
          `Amount is far above the outstanding balance of ${kes(balance)}. Check the figure and try again.`
        );
      }
      const bank = PFI_BANK_ACCOUNTS[bankIndex];
      data.set("method", "MANUAL");
      data.set("bankAccountNumber", bank.accountNumber);
      setSent({
        amount: (cents / 100).toFixed(2),
        reference,
        destination: `${bankShortName(bank)} · ${bank.accountNumber}`,
      });
    }
    setAttempted(true);
    startTransition(() => formAction(data));
  }

  const error = clientError ?? state?.error ?? null;

  return (
    <div className="pay-modal" role="presentation" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        className="pay-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button type="button" className="pay-modal__close" onClick={onClose} aria-label="Close payment dialog">
          <X size={18} strokeWidth={2.2} />
        </button>

        <header className="pay-modal__head">
          <span className={`pay-modal__head-ico${advance ? " is-credit" : ""}`} aria-hidden>
            {advance ? <Coins size={22} strokeWidth={2.15} /> : <FileText size={22} strokeWidth={2.15} />}
          </span>
          <div className="pay-modal__head-copy">
            <h2 id={titleId}>{advance ? "Make Credit Payment" : "Pay PFI"}</h2>
            {advance ? (
              <p className="pay-modal__meta">
                Pay into your customer credit account to increase your available credit for future orders.
              </p>
            ) : (
              <>
                <p className="pay-modal__ids">
                  <strong>{orderReference}</strong>
                  {pfiNumber ? (
                    <>
                      <span aria-hidden> · </span>
                      <strong>{pfiNumber}</strong>
                    </>
                  ) : null}
                </p>
                <p className="pay-modal__meta">
                  {stationName} · {organizationName}
                </p>
              </>
            )}
          </div>
        </header>

        {done ? null : <div className="pay-modal__rule" aria-hidden />}

        {!eligible ? (
          <p className="pay-modal__error" role="alert">
            There is nothing left to pay on this PFI.
          </p>
        ) : done ? (
          <section className="pay-sent" role="status">
            <style>{PAY_SENT_CSS}</style>
            <span className="pay-sent__badge" aria-hidden>
              <span>
                <Check size={26} strokeWidth={2.8} />
              </span>
            </span>
            <h3>Payment sent</h3>
            <p className="pay-sent__lead">Trinity will confirm this payment. You&apos;ll see it as confirmed once it&apos;s checked.</p>
            {sent ? (
              <div className="pay-sent__receipt">
                <div className="pay-sent__row pay-sent__row--amount">
                  <span>Amount sent</span>
                  <strong>{kes(sent.amount)}</strong>
                </div>
                <div className="pay-sent__row">
                  <span>Reference</span>
                  <strong>{sent.reference}</strong>
                </div>
                <div className="pay-sent__row">
                  <span>Paid to</span>
                  <strong>{sent.destination}</strong>
                </div>
              </div>
            ) : null}
            <p className="pay-sent__wait">
              <Clock size={14} strokeWidth={2.4} aria-hidden />
              Awaiting confirmation
            </p>
            <button type="button" className="pay-modal__submit pay-sent__done" onClick={onClose}>
              Done
            </button>
          </section>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            {advance ? (
              <section className="pay-modal__current-credit" aria-label="Current available credit">
                <div className="pay-modal__current-credit-top">
                  <span className="pay-modal__credit-ico" aria-hidden>
                    <Layers size={18} strokeWidth={2.1} />
                  </span>
                  <div>
                    <span className="pay-modal__credit-label">Current Available Credit</span>
                    <strong className="pay-modal__credit-value">
                      {availableCreditKnown && availableCreditLabel ? availableCreditLabel : "—"}
                    </strong>
                  </div>
                  <span className={`pay-modal__credit-status${availableCreditKnown ? " is-verified" : ""}`}>
                    {availableCreditKnown ? availableCreditStatus || "Verified" : availableCreditStatus || "Unavailable"}
                  </span>
                </div>
                <p className="pay-modal__credit-note">
                  Your payment will be verified by Trinity. Once confirmed, the amount will be added to your customer
                  credit and will be available for placing future orders.
                </p>
              </section>
            ) : (
            <section className="pay-modal__amount pay-modal__amount--full" aria-label="Full PFI order value">
              <div className="pay-modal__amount-left">
                <span className="pay-modal__amount-label">
                  Full PFI Order Value{vatPct ? ` (VAT ${vatPct} inclusive)` : " (VAT inclusive)"}
                </span>
                <strong className="pay-modal__amount-value">{kes(totalAmount)}</strong>
              </div>
              <div className="pay-modal__amount-right">
                <button
                  type="button"
                  className="pay-modal__breakdown-toggle"
                  onClick={() => setShowBreakdown((v) => !v)}
                  aria-expanded={showBreakdown}
                >
                  Breakdown
                  <ChevronUp size={15} className={showBreakdown ? "is-open" : ""} aria-hidden />
                </button>
                {showBreakdown && hasBreakdown ? (
                  <dl className="pay-modal__breakdown">
                    <div>
                      <dt>Subtotal (Excl. VAT)</dt>
                      <dd>{kes(subtotal!)}</dd>
                    </div>
                    <div>
                      <dt>{vatPct ? `VAT (${vatPct})` : "VAT"}</dt>
                      <dd>{kes(vatAmount!)}</dd>
                    </div>
                    <div className="is-total">
                      <dt>Total (Incl. VAT)</dt>
                      <dd>{kes(totalAmount)}</dd>
                    </div>
                  </dl>
                ) : null}
                {paidCents + waitingCents > 0 || balanceCents > 0 ? (
                  <p className="pay-modal__secondary-bal">
                    Outstanding after confirmed{waitingCents > 0 ? " / pending" : ""}:{" "}
                    <strong>{kes(balance)}</strong>
                  </p>
                ) : null}
              </div>
              {paidCents + waitingCents > 0 ? (
                <>
                  <span className="pay-modal__progress" aria-hidden>
                    <i className="is-paid" style={{ width: pct(paidCents) }} />
                    <i className="is-waiting" style={{ width: pct(waitingCents) }} />
                  </span>
                  <p className="pay-modal__split">
                    <span>
                      <b>Paid so far</b> {kes(paidAmount)}
                    </span>
                    <span>
                      <b>Waiting for confirmation</b> {kes(waitingAmount)}
                    </span>
                  </p>
                </>
              ) : null}
            </section>
            )}

            {advance ? null : (
            <section className="pay-modal__credit" aria-label="Available customer credit">
              <div className="pay-modal__credit-top">
                <span className="pay-modal__credit-ico" aria-hidden>
                  <Layers size={18} strokeWidth={2.1} />
                </span>
                <div>
                  <span className="pay-modal__credit-label">Available Customer Credit</span>
                  <strong className="pay-modal__credit-value">
                    {availableCreditKnown && availableCreditLabel ? availableCreditLabel : "—"}
                  </strong>
                </div>
                {availableCreditStatus ? (
                  <span className="pay-modal__credit-status">{availableCreditStatus}</span>
                ) : null}
              </div>
              <p className="pay-modal__credit-note">
                {availableCreditKnown
                  ? "Your available credit will be considered during payment verification. Your order will automatically be booked once receipted payments and eligible customer credit cover the full PFI value."
                  : "Customer credit could not be verified right now. You can still submit a payment for the amount you transferred."}
              </p>
            </section>
            )}

            <h3 className="pay-modal__section-title">Choose payment method</h3>
            <div className="pay-modal__methods pay-modal__methods--three" role="radiogroup" aria-label="Payment method">
              <div className="pay-modal__method is-soon" aria-disabled="true">
                <span className="pay-modal__soon">Coming soon</span>
                <span className="pay-modal__method-ico pay-modal__method-ico--mpesa" aria-hidden>
                  M-PESA
                </span>
                <span className="pay-modal__method-copy">
                  <strong>M-PESA</strong>
                  <em>Any amount</em>
                </span>
              </div>
              <button
                type="button"
                role="radio"
                aria-checked={method === "manual"}
                className={`pay-modal__method ${method === "manual" ? "is-on" : ""}`}
                onClick={() => setMethod("manual")}
              >
                <span className="pay-modal__method-ico" aria-hidden>
                  <Building2 size={18} strokeWidth={2.1} />
                </span>
                <span className="pay-modal__method-copy">
                  <strong>Manual payment</strong>
                  <em>Enter bank reference</em>
                </span>
                <i className="pay-modal__radio" aria-hidden />
              </button>
              <div className="pay-modal__method is-soon" aria-disabled="true">
                <span className="pay-modal__soon">Coming soon</span>
                <span className="pay-modal__method-ico" aria-hidden>
                  <ArrowLeftRight size={18} strokeWidth={2.1} />
                </span>
                <span className="pay-modal__method-copy">
                  <strong>Bank transfer</strong>
                  <em>Direct from your bank</em>
                </span>
              </div>
            </div>

            {method === "mpesa" ? (
              <section className="pay-modal__bank-panel" aria-label="M-PESA">
                <p className="pay-modal__bank-lead">
                  <Smartphone size={16} strokeWidth={2.2} aria-hidden />
                  Pay with a prompt on your phone
                </p>
                <div className="pay-modal__fields">
                  <label className="pay-modal__field">
                    <span>
                      M-PESA phone number <span aria-hidden>*</span>
                    </span>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="07XX XXX XXX"
                      aria-invalid={phoneCheck?.ok === false}
                    />
                    {phoneCheck?.ok === false ? <small className="pay-modal__hint is-bad">{phoneCheck.message}</small> : null}
                  </label>
                  <label className="pay-modal__field">
                    <span>
                      Amount to pay <span aria-hidden>*</span>
                    </span>
                    <input
                      value={promptAmount}
                      onChange={onGroupedInput(true, setPromptAmount)}
                      inputMode="decimal"
                      aria-invalid={Boolean(promptAmountError)}
                    />
                    <small className={`pay-modal__hint ${promptAmountError ? "is-bad" : ""}`}>
                      {promptAmountError ?? `Up to ${kes(MPESA_MAX_PER_PAYMENT.toFixed(2))} per M-PESA payment`}
                    </small>
                  </label>
                </div>
                <div className="pay-modal__inline">
                  <button type="button" className="pay-modal__cancel" disabled>
                    Send payment prompt
                  </button>
                  <p className="pay-modal__hint">
                    M-PESA prompts are being set up. For now, pay to the paybill and enter the M-PESA code below.
                  </p>
                </div>

                <p className="pay-modal__or">or</p>
                <p className="pay-modal__bank-lead">
                  Already paid by M-PESA?
                  {MPESA_PAYBILL ? (
                    <span className="pay-modal__hint">
                      Paybill {MPESA_PAYBILL} · Account {pfiNumber ?? orderReference}
                    </span>
                  ) : null}
                </p>
                <div className="pay-modal__inline">
                  <label className="pay-modal__field">
                    <span>
                      M-PESA code <span aria-hidden>*</span>
                    </span>
                    <input
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value);
                        setFound(null);
                        setCodeError(null);
                      }}
                      maxLength={12}
                      autoCapitalize="characters"
                      placeholder="e.g. TKJ4AB12CD"
                    />
                  </label>
                  <button type="button" className="pay-modal__cancel" onClick={checkCode} disabled={checking || code.trim().length < 10}>
                    {checking ? "Checking…" : "Check code"}
                  </button>
                </div>
                {found ? (
                  <p className="pay-modal__found" role="status">
                    <span className="pay-modal__found-chip">
                      <Check size={14} strokeWidth={2.6} aria-hidden /> Found
                    </span>
                    <span>
                      <b>{kes(found.amount)}</b> paid {found.date}. Ready to send to Trinity.
                    </span>
                  </p>
                ) : null}
                {codeError ? (
                  <p className="pay-modal__error" role="alert">
                    {codeError}
                  </p>
                ) : null}
              </section>
            ) : (
              <section className="pay-modal__bank-panel" aria-label="Manual payment">
                <label className="pay-modal__field">
                  <span>
                    Once you have paid, enter the bank reference number here <span aria-hidden>*</span>
                  </span>
                  <input name="bankReference" maxLength={60} autoComplete="off" required />
                  {!advance && pfiNumber ? (
                    <small className="pay-modal__hint">
                      Tip: put <b>{pfiNumber}</b> as the narration on your transfer.
                    </small>
                  ) : null}
                </label>

                <p className="pay-modal__field-label">
                  Choose which bank account you paid to <span aria-hidden>*</span>
                </p>
                <div className="pay-modal__banks" role="radiogroup" aria-label="Trinity bank account">
                  {PFI_BANK_ACCOUNTS.map((bank, index) => (
                    <button
                      key={bank.accountNumber}
                      type="button"
                      role="radio"
                      aria-checked={bankIndex === index}
                      className={`pay-modal__bank ${bankIndex === index ? "is-on" : ""}`}
                      onClick={() => setBankIndex(index)}
                    >
                      <i className="pay-modal__radio" aria-hidden />
                      <span className={`pay-modal__bank-logo ${bankLogoClass(bank)}`} aria-hidden>
                        {bankShortName(bank)}
                      </span>
                      <span className="pay-modal__bank-divider" aria-hidden />
                      <span className="pay-modal__bank-copy">
                        <strong>{bank.beneficiary}</strong>
                        <em>{bank.accountNumber}</em>
                      </span>
                      {bankIndex === index ? (
                        <Check className="pay-modal__bank-check" size={16} strokeWidth={2.6} aria-hidden />
                      ) : null}
                    </button>
                  ))}
                </div>

                <label className="pay-modal__field">
                  <span>
                    Amount actually paid (KES) <span aria-hidden>*</span>
                  </span>
                  <input
                    name="amount"
                    defaultValue={advance ? "" : formatMoney(balance)}
                    inputMode="decimal"
                    onInput={keepNumeric(true)}
                    required
                    placeholder={advance ? "" : undefined}
                  />
                  <small className="pay-modal__hint">
                    {advance
                      ? "Enter the actual amount you transferred. You can submit separate payments whenever you transfer funds to Trinity."
                      : "Enter the actual amount you transferred. You can submit partial payments. Available credit is not deducted from this field."}
                  </small>
                </label>
              </section>
            )}

            {error ? (
              <p className="pay-modal__error" role="alert">
                {error}
              </p>
            ) : null}

            <footer className="pay-modal__foot">
              {advance ? null : (
              <div className="pay-modal__trust">
                <Shield size={18} strokeWidth={2.1} aria-hidden />
                <div>
                  <strong>You&apos;ll pay {PFI_COMPANY.name.replace(/LIMITED$/i, "Limited")}.</strong>
                  <span>Trinity confirms each payment.</span>
                  <a href={`/api/orders/${orderId}/pfi`} target="_blank" rel="noopener">
                    View PFI PDF
                    <ExternalLink size={13} strokeWidth={2.2} aria-hidden />
                  </a>
                </div>
              </div>
              )}
              <div className="pay-modal__actions">
                <button type="button" className="pay-modal__cancel" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pay-modal__submit"
                  disabled={pending || (method === "mpesa" && !found)}
                >
                  {pending ? "Submitting…" : advance ? "Submit Credit Payment" : "Submit payment"}
                  <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
                </button>
              </div>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}

/** Same Pay PFI shell, for a transfer that is not tied to an order. */
export function MakeCreditPaymentButton({
  className,
  availableCreditLabel,
  availableCreditStatus = null,
  availableCreditKnown,
}: {
  className?: string;
  availableCreditLabel: string;
  availableCreditStatus?: string | null;
  availableCreditKnown: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Wallet size={16} strokeWidth={2} aria-hidden />
        Make Credit Payment
      </button>
      {mounted && open
        ? createPortal(
            <PayPfiModal
              mode="advance"
              orderId=""
              orderReference=""
              pfiNumber={null}
              stationName=""
              organizationName=""
              totalAmount="0.00"
              paidAmount="0.00"
              waitingAmount="0.00"
              balance="0.00"
              subtotal={null}
              vatAmount={null}
              vatRate={null}
              availableCreditLabel={availableCreditLabel}
              availableCreditStatus={availableCreditStatus}
              availableCreditKnown={availableCreditKnown}
              titleId={titleId}
              onClose={close}
              eligible
            />,
            document.body,
          )
        : null}
    </>
  );
}
