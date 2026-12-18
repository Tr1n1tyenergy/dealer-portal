import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Layers,
  Repeat2,
  Search,
  Users,
  WalletCards,
} from "lucide-react";
import { AdvancePaymentsPanel } from "@/components/staff/advance-payments-panel";
import { SyncFromOdooButton } from "@/components/staff/sync-from-odoo-button";
import {
  CustomerCreditDealerFilter,
  CustomerCreditStatusFilter,
} from "@/components/staff/customer-credit-filters";
import { syncCustomerCreditsAction } from "@/lib/credit/actions";
import {
  creditMoneyLabel,
  formatSyncStamp,
  odooCustomerDisplay,
  statusPillClass,
  statusPillLabel,
} from "@/lib/credit/display";
import { listDealerCreditOverview } from "@/lib/credit/service";
import { formatKes } from "@/lib/orders/money";
import { centsToAmount } from "@/lib/orders/payments";
import { canUser } from "@/lib/permissions";
import { requireInternal } from "@/lib/session";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/intelligence/retail/staff-customer-credit.css";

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

export default async function CustomerCreditPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireInternal();
  if (!canUser(session.user, "customerCredit", "view")) redirect("/intelligence/retail");
  const mayAct = canUser(session.user, "customerCredit", "act");
  const sp = await searchParams;
  const q = (one(sp.q) || "").trim();
  const status = (one(sp.status) || "all") as "all" | "VERIFIED" | "UNAVAILABLE" | "STALE" | "UNMAPPED";
  const dealer = (one(sp.dealer) || "all").trim();
  const tab = one(sp.tab) === "advance" ? "advance" : "overview";
  const page = Math.max(1, Number(one(sp.page) || 1) || 1);
  const astatus = (one(sp.astatus) || "all") as "all" | "pending" | "receipted" | "rejected";
  const range = one(sp.range) || "30";
  const sort = (one(sp.sort) || "submitted") as "submitted" | "amount" | "reference";
  const dir = one(sp.dir) === "asc" ? "asc" : "desc";
  const pageSize = 5;

  const overview = await listDealerCreditOverview({
    q,
    status,
    dealerOrganizationId: dealer !== "all" ? dealer : undefined,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });

  const totalPages = Math.max(1, Math.ceil(overview.totalDealers / pageSize));
  const from = overview.totalDealers === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, overview.totalDealers);
  const syncLabel = formatSyncStamp(overview.lastSyncAt);

  const baseQs = {
    ...(q ? { q } : {}),
    ...(status !== "all" ? { status } : {}),
    ...(dealer !== "all" ? { dealer } : {}),
  };

  return (
    <div className="scc-page">
      <header className="so-hero" aria-label="Customer Credit Management">
        <div className="so-hero__text">
          <h1>Customer Credit Management</h1>
          <p>View and manage dealer customer credit, advance payments and credit utilization from Odoo.</p>
        </div>
      </header>

      <div className="scc-wrap">
        <div className="scc-kpis" aria-label="Credit summary">
          <article className="scc-kpi">
            <span className="scc-kpi__ico" aria-hidden>
              <Layers size={18} strokeWidth={2} />
            </span>
            <div className="scc-kpi__meta">
              <p className="scc-kpi__label">Total Customer Credit</p>
              <p className="scc-kpi__value">{formatKes(centsToAmount(overview.totalCustomerCreditCents))}</p>
              <p className="scc-kpi__hint">
                {overview.includesStaleBalances ? "Verified + last-known stale" : "Verified wallets"}
              </p>
            </div>
          </article>
          <article className="scc-kpi">
            <span className="scc-kpi__ico is-green" aria-hidden>
              <Banknote size={18} strokeWidth={2} />
            </span>
            <div className="scc-kpi__meta">
              <p className="scc-kpi__label">Available Credit</p>
              <p className="scc-kpi__value">{formatKes(centsToAmount(overview.totalAvailableCents))}</p>
              <p className="scc-kpi__hint">
                {overview.includesStaleBalances ? "Includes last-known stale" : "Verified available"}
              </p>
            </div>
          </article>
          <article className="scc-kpi">
            <span className="scc-kpi__ico" aria-hidden>
              <Repeat2 size={18} strokeWidth={2} />
            </span>
            <div className="scc-kpi__meta">
              <p className="scc-kpi__label">Allocated Credit</p>
              <p className="scc-kpi__value">{formatKes(centsToAmount(overview.totalAllocatedCents))}</p>
              <p className="scc-kpi__hint">Reserved on known wallets</p>
            </div>
          </article>
          <article className="scc-kpi">
            <span className="scc-kpi__ico" aria-hidden>
              <WalletCards size={18} strokeWidth={2} />
            </span>
            <div className="scc-kpi__meta">
              <p className="scc-kpi__label">Advance Payments</p>
              <p className="scc-kpi__value">{overview.advancePaymentsLabel}</p>
              <p className="scc-kpi__hint">Awaiting verification</p>
            </div>
          </article>
          <article className="scc-kpi">
            <span className="scc-kpi__ico" aria-hidden>
              <Users size={18} strokeWidth={2} />
            </span>
            <div className="scc-kpi__meta">
              <p className="scc-kpi__label">Dealers with Credit</p>
              <p className="scc-kpi__value">{overview.dealersWithCredit}</p>
              <p className="scc-kpi__hint">
                Available &gt; 0 · {overview.verifiedCount} verified
                {overview.staleCount ? ` · ${overview.staleCount} stale` : ""} · {overview.unavailableCount}{" "}
                unavailable
              </p>
            </div>
          </article>
        </div>

        <section className="scc-shell">
          {overview.partialAggregate ? (
            <p className="scc-alert scc-alert--in-shell" role="status">
              Some Odoo partners are shared across dealer organizations. Totals are counted once per partner.
            </p>
          ) : null}
          <div className="scc-tabs" role="tablist" aria-label="Credit views">
            <Link
              href={`/intelligence/retail/customer-credit${qs({ ...baseQs, tab: undefined })}`}
              className={`scc-tab${tab === "overview" ? " is-active" : ""}`}
              role="tab"
              aria-selected={tab === "overview"}
            >
              <Users size={15} strokeWidth={2.2} aria-hidden />
              Dealer Credit Overview
            </Link>
            <Link
              href={`/intelligence/retail/customer-credit${qs({ ...baseQs, tab: "advance" })}`}
              className={`scc-tab${tab === "advance" ? " is-active" : ""}`}
              role="tab"
              aria-selected={tab === "advance"}
            >
              <WalletCards size={15} strokeWidth={2.2} aria-hidden />
              Advance Payments
            </Link>
          </div>

          {tab === "overview" ? (
            <>
              <div className="scc-toolbar">
                <form className="scc-search" method="get">
                  <Search className="scc-search__ico" size={15} strokeWidth={2.2} aria-hidden />
                  <label className="visually-hidden" htmlFor="scc-q">
                    Search dealer or station
                  </label>
                  <input
                    id="scc-q"
                    name="q"
                    defaultValue={q}
                    placeholder="Search dealer or station…"
                  />
                  {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
                  {dealer !== "all" ? <input type="hidden" name="dealer" value={dealer} /> : null}
                </form>
                <CustomerCreditDealerFilter
                  q={q}
                  status={status}
                  dealer={dealer}
                  dealers={overview.dealerOptions}
                />
                <CustomerCreditStatusFilter q={q} status={status} dealer={dealer} />
                <div className="scc-toolbar__sync">
                  {mayAct ? (
                    <form action={syncCustomerCreditsAction}>
                      <SyncFromOdooButton />
                    </form>
                  ) : null}
                  <p className="scc-sync-stamp">
                    {syncLabel ? `Last Sync: ${syncLabel}` : "Last Sync: not yet synced"}
                  </p>
                </div>
              </div>

              {overview.rows.length === 0 ? (
                <div className="scc-empty">
                  {q || status !== "all" || dealer !== "all"
                    ? "No dealers match these filters."
                    : "No dealer credit rows yet. Sync from Odoo to verify balances."}
                </div>
              ) : (
                <div className="scc-table-wrap">
                  <table className="scc-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Dealer / Station</th>
                        <th>Customer Code (Odoo)</th>
                        <th className="is-num">Total Credit</th>
                        <th className="is-num">Allocated</th>
                        <th className="is-num">Available</th>
                        <th className="is-num">Advance Payments</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.rows.map((row, i) => {
                        const code = odooCustomerDisplay(row.odooCode, row.odooPartnerId);
                        const total = creditMoneyLabel(row.totalCreditCents, row.status);
                        const alloc = creditMoneyLabel(row.reservedCents, row.status);
                        const avail = creditMoneyLabel(row.availableCents, row.status);
                        return (
                          <tr key={`${row.dealerOrganizationId}-${row.odooPartnerId ?? "x"}`}>
                            <td className="is-muted">{from + i}</td>
                            <td>
                              <div className="scc-table__dealer">
                                <strong>{row.dealerName}</strong>
                                <span>{row.stationLabel}</span>
                              </div>
                            </td>
                            <td title={code.full ?? undefined}>{code.short}</td>
                            <td className={`is-num${total.known ? "" : " is-muted"}`}>{total.text}</td>
                            <td className={`is-num${alloc.known ? "" : " is-muted"}`}>{alloc.text}</td>
                            <td className={`is-num${avail.known ? " is-avail" : " is-muted"}`}>{avail.text}</td>
                            <td className="is-num">
                              {row.advancePendingCents > 0 ? formatKes(centsToAmount(row.advancePendingCents)) : "—"}
                            </td>
                            <td>
                              <span className={`scc-status ${statusPillClass(row.status)}`}>
                                {statusPillLabel(row.status)}
                              </span>
                            </td>
                            <td>
                              <Link
                                className="scc-btn scc-btn--ghost scc-btn--detail"
                                href={`/intelligence/retail/customer-credit/${row.dealerOrganizationId}`}
                              >
                                View Details
                                <ArrowRight size={13} strokeWidth={2.4} aria-hidden />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="scc-pager">
                <p className="scc-pager__meta">
                  Showing {from}–{to} of {overview.totalDealers} dealers
                </p>
                <div className="scc-pager__nav">
                  <Link
                    className={`scc-pagebtn${page <= 1 ? " is-disabled" : ""}`}
                    href={`/intelligence/retail/customer-credit${qs({
                      ...baseQs,
                      page: String(Math.max(1, page - 1)),
                    })}`}
                    aria-label="Previous page"
                  >
                    <ArrowLeft size={14} strokeWidth={2.3} />
                  </Link>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .filter((n) => n === 1 || n === totalPages || Math.abs(n - page) <= 2)
                    .reduce<number[]>((acc, n, i, arr) => {
                      if (i > 0 && n - arr[i - 1] > 1) acc.push(-1);
                      acc.push(n);
                      return acc;
                    }, [])
                    .map((n, i) =>
                      n < 0 ? (
                        <span key={`e-${i}`} className="scc-pagebtn is-disabled">
                          …
                        </span>
                      ) : (
                        <Link
                          key={n}
                          className={`scc-pagebtn${n === page ? " is-active" : ""}`}
                          href={`/intelligence/retail/customer-credit${qs({
                            ...baseQs,
                            page: String(n),
                          })}`}
                        >
                          {n}
                        </Link>
                      )
                    )}
                  <Link
                    className={`scc-pagebtn${page >= totalPages ? " is-disabled" : ""}`}
                    href={`/intelligence/retail/customer-credit${qs({
                      ...baseQs,
                      page: String(Math.min(totalPages, page + 1)),
                    })}`}
                    aria-label="Next page"
                  >
                    <ArrowRight size={14} strokeWidth={2.3} />
                  </Link>
                </div>
              </div>
            </>
          ) : null}

          {tab === "advance" ? (
            <AdvancePaymentsPanel q={q} status={astatus} range={range} sort={sort} dir={dir} page={page} />
          ) : null}
        </section>
      </div>
    </div>
  );
}
