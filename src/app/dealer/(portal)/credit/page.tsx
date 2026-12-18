import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Layers,
  PieChart,
  Repeat2,
  Search,
  WalletCards,
} from "lucide-react";
import { MakeCreditPaymentButton } from "@/components/dealer/pay-pfi-panel";
import { standalonePrepaymentSupported } from "@/lib/integrations/odoo/standalone-prepayment";
import { requireDealer } from "@/lib/session";
import {
  getDealerCreditSummary,
  listDealerCreditHistory,
} from "@/lib/credit/dealer-scope";
import { cn } from "@/lib/utils";
import "../../dealer-portal-hero.css";
import "../../dealer-credit.css";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function qs(parts: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(parts)) {
    if (v) p.set(k, v);
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default async function DealerCreditHistoryPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireDealer();
  const orgId = session.user.dealerOrganizationId!;
  const sp = await searchParams;
  const q = (one(sp.q) || "").trim();
  const tab = (one(sp.tab) || "credit") as "credit" | "payments" | "all";
  const range = one(sp.range) || "90";
  const page = Math.max(1, Number(one(sp.page) || 1) || 1);
  const pageSize = 10;

  const from =
    range === "30"
      ? new Date(Date.now() - 30 * 864e5).toISOString()
      : range === "all"
        ? null
        : new Date(Date.now() - 90 * 864e5).toISOString();

  const [summary, history] = await Promise.all([
    getDealerCreditSummary(orgId),
    listDealerCreditHistory(orgId, {
      q,
      tab,
      from,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(history.total / pageSize));
  const fromRow = history.total === 0 ? 0 : (page - 1) * pageSize + 1;
  const toRow = Math.min(page * pageSize, history.total);
  const baseQs = {
    q: q || undefined,
    tab: tab === "credit" ? undefined : tab,
    range: range === "90" ? undefined : range,
  };

  return (
    <div className="dc-page">
      <header className="dd__hero" aria-label="Credit & Payment History">
        <div className="dd__hero-inner">
          <p className="dc-crumb">
            <Link href="/dealer/dashboard">Customer Credit</Link>
            {" / "}
            Credit &amp; Payment History
          </p>
          <h1>Credit &amp; Payment History</h1>
          <p>View your customer credit balance, credit payments and advance payments.</p>
        </div>
      </header>

      <div className="dc-wrap">
        <div className="dc-kpis" aria-label="Credit summary">
          <article className="dc-kpi">
            <span className="dc-kpi__ico" aria-hidden>
              <Layers size={18} />
            </span>
            <div className="dc-kpi__meta">
              <p className="dc-kpi__label">Available Customer Credit</p>
              <p className="dc-kpi__value">{summary.availableLabel}</p>
              <p className="dc-kpi__hint">
                {summary.statusLabel}
                {summary.syncLabel ? ` · ${summary.syncLabel}` : ""}
              </p>
            </div>
          </article>
          <article className="dc-kpi">
            <span className="dc-kpi__ico is-gold" aria-hidden>
              <PieChart size={18} />
            </span>
            <div className="dc-kpi__meta">
              <p className="dc-kpi__label">Allocated Credit</p>
              <p className="dc-kpi__value">{summary.reservedLabel}</p>
              <p className="dc-kpi__hint">Reserved on open orders</p>
            </div>
          </article>
          <article className="dc-kpi">
            <span className="dc-kpi__ico" aria-hidden>
              <Repeat2 size={18} />
            </span>
            <div className="dc-kpi__meta">
              <p className="dc-kpi__label">Pending Order Payments</p>
              <p className="dc-kpi__value">{summary.pendingOrderPaymentsLabel}</p>
              <p className="dc-kpi__hint">
                {summary.pendingOrderPaymentCount} awaiting verification
              </p>
            </div>
          </article>
          <article className="dc-kpi">
            <span className="dc-kpi__ico is-gold" aria-hidden>
              <WalletCards size={18} />
            </span>
            <div className="dc-kpi__meta">
              <p className="dc-kpi__label">Pending advances</p>
              <p className="dc-kpi__value">{summary.pendingAdvancePaymentsLabel}</p>
              <p className="dc-kpi__hint">Awaiting verification — not available credit</p>
            </div>
          </article>
        </div>

        <section className="dc-shell">
          <div className="dc-tabs" role="tablist" aria-label="History views">
            <Link
              href={`/dealer/credit${qs({ ...baseQs, tab: undefined, page: undefined })}`}
              className={cn("dc-tab", tab === "credit" && "is-active")}
              role="tab"
              aria-selected={tab === "credit"}
            >
              Credit Transactions
            </Link>
            <Link
              href={`/dealer/credit${qs({ ...baseQs, tab: "payments", page: undefined })}`}
              className={cn("dc-tab", tab === "payments" && "is-active")}
              role="tab"
              aria-selected={tab === "payments"}
            >
              Order Payments
            </Link>
            <Link
              href={`/dealer/credit${qs({ ...baseQs, tab: "all", page: undefined })}`}
              className={cn("dc-tab", tab === "all" && "is-active")}
              role="tab"
              aria-selected={tab === "all"}
            >
              All Transactions
            </Link>
          </div>

          <div className="dc-toolbar">
            <form className="dc-search" method="get">
              <Search className="dc-search__ico" size={15} strokeWidth={2.2} aria-hidden />
              <label className="visually-hidden" htmlFor="dc-q">
                Search
              </label>
              <input
                id="dc-q"
                name="q"
                defaultValue={q}
                placeholder="Search by reference, order, or description…"
              />
              {tab !== "credit" ? <input type="hidden" name="tab" value={tab} /> : null}
              {range !== "90" ? <input type="hidden" name="range" value={range} /> : null}
            </form>
            <div className="dc-tabs" style={{ padding: 0, border: 0 }} role="group" aria-label="Date range">
              {(
                [
                  ["30", "Last 30 days"],
                  ["90", "Last 90 days"],
                  ["all", "All time"],
                ] as const
              ).map(([value, label]) => (
                <Link
                  key={value}
                  href={`/dealer/credit${qs({
                    ...baseQs,
                    range: value === "90" ? undefined : value,
                    page: undefined,
                  })}`}
                  className={cn("dc-tab", range === value && "is-active")}
                >
                  {label}
                </Link>
              ))}
            </div>
            <div className="dc-toolbar__actions">
              {standalonePrepaymentSupported() ? (
                <MakeCreditPaymentButton
                  className="dc-btn dc-btn--gold"
                  availableCreditLabel={summary.availableLabel}
                  availableCreditStatus={summary.statusLabel}
                  availableCreditKnown={summary.availableKnown}
                />
              ) : (
                <button type="button" className="dc-btn dc-btn--gold" disabled title="Coming in Phase 3">
                  Make Credit Payment · Coming soon
                </button>
              )}
              <button type="button" className="dc-btn dc-btn--ghost" disabled title="Coming soon">
                <Download size={15} strokeWidth={2.2} aria-hidden />
                Download Statement
              </button>
            </div>
          </div>

          {history.rows.length === 0 ? (
            <div className="dc-empty">
              {q ? "No transactions match this search." : "No credit or payment movements recorded yet."}
            </div>
          ) : (
            <div className="dc-table-wrap">
              <table className="dc-table">
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Reference</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th className="is-num">Amount (KES)</th>
                    <th>Status</th>
                    <th>Order</th>
                  </tr>
                </thead>
                <tbody>
                  {history.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatWhen(row.createdAt)}</td>
                      <td>{row.reference}</td>
                      <td>
                        <span className="dc-type">{row.typeLabel}</span>
                      </td>
                      <td>{row.description}</td>
                      <td
                        className={cn(
                          "is-num",
                          row.direction === "in" && "is-in",
                          row.direction === "out" && "is-out"
                        )}
                      >
                        {row.amountLabel}
                      </td>
                      <td>{row.statusLabel}</td>
                      <td>
                        {row.orderId && row.orderReference ? (
                          <Link href={`/dealer/orders/${row.orderId}`} className="dc-tab" style={{ padding: "0.25rem 0.5rem" }}>
                            {row.orderReference}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="dc-pager">
            <p className="dc-pager__meta">
              Showing {fromRow}–{toRow} of {history.total}
              {summary.syncLabel ? ` · Last verified ${summary.syncLabel}` : ""}
            </p>
            <div className="dc-pager__nav">
              <Link
                className={cn("dc-pagebtn", page <= 1 && "is-disabled")}
                href={`/dealer/credit${qs({ ...baseQs, page: String(Math.max(1, page - 1)) })}`}
                aria-label="Previous page"
              >
                <ArrowLeft size={14} />
              </Link>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((n) => n === 1 || n === totalPages || Math.abs(n - page) <= 1)
                .reduce<number[]>((acc, n, i, arr) => {
                  if (i > 0 && n - arr[i - 1]! > 1) acc.push(-1);
                  acc.push(n);
                  return acc;
                }, [])
                .map((n, i) =>
                  n < 0 ? (
                    <span key={`e-${i}`} className="dc-pagebtn is-disabled">
                      …
                    </span>
                  ) : (
                    <Link
                      key={n}
                      className={cn("dc-pagebtn", n === page && "is-active")}
                      href={`/dealer/credit${qs({ ...baseQs, page: String(n) })}`}
                    >
                      {n}
                    </Link>
                  )
                )}
              <Link
                className={cn("dc-pagebtn", page >= totalPages && "is-disabled")}
                href={`/dealer/credit${qs({ ...baseQs, page: String(Math.min(totalPages, page + 1)) })}`}
                aria-label="Next page"
              >
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>

        <p className="dc-note" role="note">
          Customer credit is prepaid funds Trinity has already receipted for your account. Using credit on an
          order reduces available credit; amendment or overpayment surplus can increase it after verification.
          A submitted advance payment stays pending until Trinity receipts it in Odoo.
        </p>
      </div>
    </div>
  );
}
