import Link from "next/link";
import { Check, Clock, Info, RefreshCw, Search, XCircle } from "lucide-react";
import {
  advanceStatusLabel,
  listAdvancePayments,
  type AdvanceListStatus,
} from "@/lib/orders/advance-payments";
import { formatKes } from "@/lib/orders/money";
import { centsToAmount } from "@/lib/orders/payments";

function qs(parts: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(parts)) {
    if (v) p.set(k, v);
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

const STATUSES: Array<[AdvanceListStatus, string]> = [
  ["all", "All"],
  ["pending", "Pending verification"],
  ["receipted", "Receipted"],
  ["rejected", "Rejected"],
];

export async function AdvancePaymentsPanel({
  q,
  status,
  range,
  sort,
  dir,
  page,
}: {
  q: string;
  status: AdvanceListStatus;
  range: string;
  sort: "submitted" | "amount" | "reference";
  dir: "asc" | "desc";
  page: number;
}) {
  const pageSize = 8;
  const listed = await listAdvancePayments({ q, status, range, sort, dir, page, pageSize });
  const totalPages = Math.max(1, Math.ceil(listed.total / pageSize));
  const base = {
    tab: "advance",
    ...(q ? { q } : {}),
    ...(status !== "all" ? { astatus: status } : {}),
    ...(range !== "30" ? { range } : {}),
    ...(sort !== "submitted" ? { sort } : {}),
    ...(dir !== "desc" ? { dir } : {}),
  };
  const href = (extra: Record<string, string | undefined>) =>
    `/intelligence/retail/customer-credit${qs({ ...base, page: undefined, ...extra })}`;
  const sortHref = (key: "submitted" | "amount" | "reference") =>
    href({ sort: key, dir: sort === key && dir === "desc" ? "asc" : "desc", page: undefined });

  const money = (cents: number) => formatKes(centsToAmount(cents));

  return (
    <>
      <div className="scc-adv-kpis" aria-label="Advance payment totals">
        <article className="scc-adv-kpi">
          <span className="scc-adv-kpi__ico is-amber" aria-hidden>
            <Clock size={16} strokeWidth={2.1} />
          </span>
          <div>
            <p>Pending verification</p>
            <strong>{listed.metrics.pendingCount}</strong>
            <em>{money(listed.metrics.pendingCents)}</em>
          </div>
        </article>
        <article className="scc-adv-kpi">
          <span className="scc-adv-kpi__ico is-green" aria-hidden>
            <Check size={16} strokeWidth={2.2} />
          </span>
          <div>
            <p>Receipted</p>
            <strong>{listed.metrics.receiptedCount}</strong>
            <em>{money(listed.metrics.receiptedCents)}</em>
          </div>
        </article>
        <article className="scc-adv-kpi">
          <span className="scc-adv-kpi__ico is-red" aria-hidden>
            <XCircle size={16} strokeWidth={2.1} />
          </span>
          <div>
            <p>Rejected</p>
            <strong>{listed.metrics.rejectedCount}</strong>
            <em>{money(listed.metrics.rejectedCents)}</em>
          </div>
        </article>
        <article className="scc-adv-kpi">
          <span className="scc-adv-kpi__ico is-blue" aria-hidden>
            <RefreshCw size={16} strokeWidth={2.1} />
          </span>
          <div>
            <p>Total pending value</p>
            <strong>{money(listed.metrics.pendingCents)}</strong>
            <em>Awaiting verification</em>
          </div>
        </article>
      </div>

      <div className="scc-toolbar">
        <form className="scc-search" method="get" action="/intelligence/retail/customer-credit">
          <Search className="scc-search__ico" size={15} strokeWidth={2.2} aria-hidden />
          <label className="visually-hidden" htmlFor="scc-adv-q">
            Search advance payments
          </label>
          <input
            id="scc-adv-q"
            name="q"
            defaultValue={q}
            placeholder="Search by dealer, station or payment reference…"
          />
          <input type="hidden" name="tab" value="advance" />
          {status !== "all" ? <input type="hidden" name="astatus" value={status} /> : null}
          {range !== "30" ? <input type="hidden" name="range" value={range} /> : null}
        </form>
        <div className="scc-adv-filters" role="group" aria-label="Status">
          {STATUSES.map(([value, label]) => (
            <Link key={value} href={href({ astatus: value === "all" ? undefined : value })} className={status === value ? "is-on" : undefined}>
              {label}
            </Link>
          ))}
        </div>
        <div className="scc-adv-filters" role="group" aria-label="Date range">
          {(
            [
              ["30", "Last 30 days"],
              ["90", "Last 90 days"],
              ["all", "All time"],
            ] as const
          ).map(([value, label]) => (
            <Link key={value} href={href({ range: value === "30" ? undefined : value })} className={range === value ? "is-on" : undefined}>
              {label}
            </Link>
          ))}
        </div>
        <Link href={href({})} className="scc-btn scc-btn--ghost">
          <RefreshCw size={14} strokeWidth={2.2} aria-hidden />
          Refresh
        </Link>
      </div>

      {listed.rows.length === 0 ? (
        <div className="scc-empty">No advance payments match these filters.</div>
      ) : (
        <div className="scc-table-wrap">
          <table className="scc-table scc-table--dense">
            <thead>
              <tr>
                <th>
                  <Link href={sortHref("reference")}>Payment reference</Link>
                </th>
                <th>Dealer / Station</th>
                <th>Bank</th>
                <th>Bank transaction reference</th>
                <th className="is-num">
                  <Link href={sortHref("amount")}>Amount (KES)</Link>
                </th>
                <th>
                  <Link href={sortHref("submitted")}>Submitted date</Link>
                </th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {listed.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.reference}</td>
                  <td>
                    <div className="scc-table__dealer">
                      <strong>{row.dealerName}</strong>
                      <span>{row.stationLabel}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`scc-bank${row.bankLabel === "EQUITY" ? " is-equity" : ""}`}>{row.bankLabel}</span>
                  </td>
                  <td>{row.bankReference}</td>
                  <td className="is-num">{row.amount.replace(/^KES\s*/, "")}</td>
                  <td>
                    {row.submittedAt.toLocaleString("en-GB", {
                      timeZone: "Africa/Nairobi",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td>
                    <span className={`scc-adv-status is-${row.status.toLowerCase()}`}>
                      {advanceStatusLabel(row.status, row.odooError)}
                    </span>
                  </td>
                  <td>
                    <Link className={row.open ? "scc-btn scc-btn--gold" : "scc-btn scc-btn--ghost"} href={`/intelligence/retail/customer-credit/advances/${row.id}`}>
                      {row.open ? "Review payment" : "View details"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <div className="scc-pager scc-pager--links">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={href({ page: n === 1 ? undefined : String(n) })} className={n === page ? "is-on" : undefined}>
              {n}
            </Link>
          ))}
        </div>
      ) : null}

      <p className="scc-note" role="note">
        <Info size={15} strokeWidth={2.2} aria-hidden />
        Advance payments are standalone dealer payments (not linked to a specific order). Once verified and receipted, the amount is added to the customer&apos;s available credit in Odoo for future orders.
      </p>
    </>
  );
}
