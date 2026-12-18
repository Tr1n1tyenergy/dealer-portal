import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  Building2,
  History,
  Info,
  Layers,
  LayoutGrid,
  LayoutList,
  RefreshCw,
  Repeat2,
  ShoppingBag,
} from "lucide-react";
import { syncCustomerCreditsAction } from "@/lib/credit/actions";
import {
  creditMoneyLabel,
  formatSyncStamp,
  odooCustomerDisplay,
  statusPillClass,
  statusPillLabel,
} from "@/lib/credit/display";
import {
  getVerifiedPartnerCredit,
  listCreditFundedOrders,
  listCreditTransactions,
  listOdooLedgerHistory,
  resolveDealerPartner,
} from "@/lib/credit/service";
import { formatKes } from "@/lib/orders/money";
import { centsToAmount } from "@/lib/orders/payments";
import { canUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireInternal } from "@/lib/session";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/intelligence/retail/staff-customer-credit.css";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

const TXN_LABEL: Record<string, string> = {
  AMENDMENT_SURPLUS: "Amendment surplus",
  OVERPAYMENT_SURPLUS: "Overpayment surplus",
  ALLOCATION: "Allocation",
  RELEASE: "Release",
  REVERSAL: "Reversal",
  OPENING_SNAPSHOT: "Verified snapshot",
  DEPOSIT_SYNC: "Deposit sync",
};

export default async function CustomerCreditDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ dealerOrgId: string }>;
  searchParams: SearchParams;
}) {
  const session = await requireInternal();
  if (!canUser(session.user, "customerCredit", "view")) redirect("/intelligence/retail");
  const mayAct = canUser(session.user, "customerCredit", "act");
  const { dealerOrgId } = await params;
  const sp = await searchParams;
  const section = (one(sp.section) || "overview") as
    | "overview"
    | "transactions"
    | "payments"
    | "orders";

  const resolved = await resolveDealerPartner(dealerOrgId);
  if (!resolved) notFound();

  const credit = await getVerifiedPartnerCredit(dealerOrgId, { refresh: false });
  const status = credit?.status ?? (resolved.odooPartnerId ? "UNAVAILABLE" : "UNMAPPED");
  const availableCents = credit?.availableCents ?? 0;
  const reservedCents = credit?.reservedCents ?? 0;
  const totalCents = availableCents + reservedCents;
  const known = status === "VERIFIED" || status === "STALE";
  const utilPct = totalCents > 0 ? Math.min(100, Math.round((reservedCents / totalCents) * 100)) : 0;
  const code = odooCustomerDisplay(resolved.odooCode, resolved.odooPartnerId);
  const syncLabel = formatSyncStamp(credit?.verifiedAt);

  const totalLabel = creditMoneyLabel(totalCents, status);
  const allocLabel = creditMoneyLabel(reservedCents, status);
  const availLabel = creditMoneyLabel(availableCents, status);

  const txns = section === "transactions" || section === "overview" ? await listCreditTransactions(dealerOrgId, 60) : [];
  const ledger = section === "transactions" ? await listOdooLedgerHistory(dealerOrgId, 40) : [];
  const fundedOrders = section === "orders" ? await listCreditFundedOrders(dealerOrgId, 40) : [];
  const payments =
    section === "payments"
      ? await prisma.paymentRecord.findMany({
          where: {
            OR: [{ order: { dealerOrganizationId: dealerOrgId } }, { kind: "ADVANCE", dealerOrganizationId: dealerOrgId }],
          },
          orderBy: { createdAt: "desc" },
          take: 40,
          select: {
            id: true,
            kind: true,
            reference: true,
            amount: true,
            status: true,
            method: true,
            createdAt: true,
            bankReference: true,
            mpesaCode: true,
            odooPaymentId: true,
            order: { select: { reference: true } },
          },
        })
      : [];

  const tabHref = (s: string) =>
    `/intelligence/retail/customer-credit/${dealerOrgId}${s === "overview" ? "" : `?section=${s}`}`;

  return (
    <div className="scc-page">
      <header className="so-hero" aria-label="Customer Credit Details">
        <div className="so-hero__text">
          <h1>Customer Credit Details</h1>
          <p>View credit information, transactions and payment history for a dealer.</p>
        </div>
      </header>

      <div className="scc-wrap">
        <section className="scc-shell" style={{ padding: "0.95rem 1rem 1rem" }}>
          <Link href="/intelligence/retail/customer-credit" className="scc-back">
            <ArrowLeft size={15} strokeWidth={2.3} aria-hidden />
            Back to Customer Credit Management
          </Link>

          <div className="scc-identity">
            <div className="scc-identity__left">
              <span className="scc-identity__mark" aria-hidden>
                <Building2 size={20} strokeWidth={2} />
              </span>
              <div>
                <div className="scc-identity__title-row">
                  <h2 className="scc-identity__name">{resolved.dealerName}</h2>
                  <span className={`scc-status ${statusPillClass(status)}`}>{statusPillLabel(status)}</span>
                </div>
                <p className="scc-identity__sub">
                  {code.short}
                  {resolved.stationLabel ? ` · ${resolved.stationLabel}` : ""}
                </p>
              </div>
            </div>
            <div className="scc-identity__actions">
              {mayAct ? (
                <form action={syncCustomerCreditsAction}>
                  <input type="hidden" name="dealerOrganizationId" value={dealerOrgId} />
                  <button type="submit" className="scc-btn scc-btn--gold">
                    <RefreshCw size={15} strokeWidth={2.2} aria-hidden />
                    Refresh from Odoo
                  </button>
                </form>
              ) : null}
            </div>
          </div>

          <div className="scc-detail-kpis" aria-label="Dealer credit summary">
            <article className="scc-kpi">
              <span className="scc-kpi__ico" aria-hidden>
                <Layers size={18} strokeWidth={2} />
              </span>
              <div className="scc-kpi__meta">
                <p className="scc-kpi__label">Total Customer Credit</p>
                <p className="scc-kpi__value">{totalLabel.text}</p>
              </div>
            </article>
            <article className="scc-kpi">
              <span className="scc-kpi__ico" aria-hidden>
                <Repeat2 size={18} strokeWidth={2} />
              </span>
              <div className="scc-kpi__meta">
                <p className="scc-kpi__label">Allocated Credit</p>
                <p className="scc-kpi__value">{allocLabel.text}</p>
              </div>
            </article>
            <article className="scc-kpi">
              <span className="scc-kpi__ico is-green" aria-hidden>
                <Banknote size={18} strokeWidth={2} />
              </span>
              <div className="scc-kpi__meta">
                <p className="scc-kpi__label">Available Credit</p>
                <p className="scc-kpi__value">{availLabel.text}</p>
              </div>
            </article>
            <article className="scc-kpi">
              <span className="scc-kpi__ico" aria-hidden>
                <History size={18} strokeWidth={2} />
              </span>
              <div className="scc-kpi__meta">
                <p className="scc-kpi__label">Credit Verification</p>
                <p className="scc-kpi__value" style={{ fontSize: "1rem" }}>
                  {statusPillLabel(status)}
                </p>
                <p className="scc-kpi__hint">{syncLabel ? `Verified ${syncLabel}` : credit?.message || "Not synced"}</p>
              </div>
            </article>
          </div>

          <div className="scc-tabs" role="tablist" aria-label="Credit detail sections">
            <Link
              href={tabHref("overview")}
              className={`scc-tab${section === "overview" ? " is-active" : ""}`}
              role="tab"
              aria-selected={section === "overview"}
            >
              <LayoutGrid size={15} strokeWidth={2.2} aria-hidden />
              Credit Overview
            </Link>
            <Link
              href={tabHref("transactions")}
              className={`scc-tab${section === "transactions" ? " is-active" : ""}`}
              role="tab"
              aria-selected={section === "transactions"}
            >
              <LayoutList size={15} strokeWidth={2.2} aria-hidden />
              Credit Transactions
            </Link>
            <Link
              href={tabHref("payments")}
              className={`scc-tab${section === "payments" ? " is-active" : ""}`}
              role="tab"
              aria-selected={section === "payments"}
            >
              <History size={15} strokeWidth={2.2} aria-hidden />
              Payment History
            </Link>
            <Link
              href={tabHref("orders")}
              className={`scc-tab${section === "orders" ? " is-active" : ""}`}
              role="tab"
              aria-selected={section === "orders"}
            >
              <ShoppingBag size={15} strokeWidth={2.2} aria-hidden />
              Credit-Funded Orders
            </Link>
          </div>

          <div className="scc-detail-body">
            {section === "overview" ? (
              <div className="scc-overview-grid">
                <div style={{ display: "grid", gap: "0.85rem" }}>
                  <section className="scc-panel">
                    <div className="scc-panel__head">
                      <span className="scc-panel__head-ico" aria-hidden>
                        <Info size={14} strokeWidth={2.2} />
                      </span>
                      <h3 className="scc-panel__title">Credit Information</h3>
                    </div>
                    <div className="scc-info-grid">
                      <dl>
                        <dt>Odoo customer code</dt>
                        <dd title={code.full ?? undefined}>{code.short}</dd>
                      </dl>
                      <dl>
                        <dt>Dealer / Company</dt>
                        <dd>{resolved.dealerName}</dd>
                      </dl>
                      <dl>
                        <dt>Station</dt>
                        <dd>{resolved.stationLabel}</dd>
                      </dl>
                      <dl>
                        <dt>Total Customer Credit</dt>
                        <dd>{totalLabel.text}</dd>
                      </dl>
                      <dl>
                        <dt>Allocated credit</dt>
                        <dd>{allocLabel.text}</dd>
                      </dl>
                      <dl>
                        <dt>Available credit</dt>
                        <dd>{availLabel.text}</dd>
                      </dl>
                      <dl>
                        <dt>Verification status</dt>
                        <dd>
                          <span className={`scc-status ${statusPillClass(status)}`}>{statusPillLabel(status)}</span>
                        </dd>
                      </dl>
                      <dl>
                        <dt>Last Odoo verification</dt>
                        <dd>{syncLabel ?? "—"}</dd>
                      </dl>
                    </div>
                  </section>

                  <section className="scc-panel">
                    <div className="scc-panel__head">
                      <span className="scc-panel__head-ico" aria-hidden>
                        <Repeat2 size={14} strokeWidth={2.2} />
                      </span>
                      <h3 className="scc-panel__title">Credit Utilization</h3>
                      <span className="scc-panel__aside">
                        {known
                          ? `${formatKes(centsToAmount(reservedCents))} of ${formatKes(centsToAmount(totalCents))}`
                          : "—"}
                      </span>
                    </div>
                    <div className="scc-util">
                      <div className="scc-util__bar" aria-hidden>
                        <div className="scc-util__fill" style={{ width: `${known ? utilPct : 0}%` }} />
                      </div>
                      <div className="scc-util__meta">
                        <span>Reserved vs current wallet</span>
                        <span className="scc-util__pct">{known ? `${utilPct}%` : "—"}</span>
                      </div>
                    </div>
                  </section>
                </div>

                <section className="scc-panel">
                  <div className="scc-panel__head">
                    <span className="scc-panel__head-ico" aria-hidden>
                      <History size={14} strokeWidth={2.2} />
                    </span>
                    <h3 className="scc-panel__title">Credit Verification</h3>
                  </div>
                  <ul className="scc-verify-rows">
                    <li>
                      <span>Odoo status</span>
                      <span>{statusPillLabel(status)}</span>
                    </li>
                    <li>
                      <span>Account mapping</span>
                      <span>{resolved.odooPartnerId != null ? "Mapped" : "Unmapped"}</span>
                    </li>
                    <li>
                      <span>Last verification</span>
                      <span>{syncLabel ?? "—"}</span>
                    </li>
                    <li>
                      <span>Available credit</span>
                      <span>{availLabel.text}</span>
                    </li>
                    <li>
                      <span>Reserved / allocated</span>
                      <span>{allocLabel.text}</span>
                    </li>
                    <li className="is-total">
                      <span>Wallet total</span>
                      <span>{totalLabel.text}</span>
                    </li>
                  </ul>
                </section>
              </div>
            ) : null}

            {section === "transactions" ? (
              <div className="scc-table-wrap">
                {txns.length === 0 && ledger.length === 0 ? (
                  <div className="scc-empty">No credit transactions recorded for this dealer yet.</div>
                ) : (
                  <table className="scc-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Type</th>
                        <th className="is-num">Amount</th>
                        <th>Reference</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {txns.map((t) => (
                        <tr key={t.id}>
                          <td>
                            {new Date(t.createdAt).toLocaleString("en-GB", {
                              timeZone: "Africa/Nairobi",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="scc-txn-type">{TXN_LABEL[t.type] ?? t.type}</td>
                          <td className="is-num">{formatKes(t.amount)}</td>
                          <td>{t.odooSourceRef || t.orderId || t.odooLedgerId || "—"}</td>
                          <td>{t.note || "—"}</td>
                        </tr>
                      ))}
                      {ledger.map((row) => (
                        <tr key={`odoo-${row.id}`}>
                          <td>{row.date || "—"}</td>
                          <td className="scc-txn-type">Odoo · {row.transactionType}</td>
                          <td className="is-num">{formatKes(String(row.signedAmount))}</td>
                          <td>
                            {row.name}
                            {row.saleOrderId ? ` · SO ${row.saleOrderId}` : ""}
                          </td>
                          <td>{row.sourceRef || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : null}

            {section === "payments" ? (
              <div className="scc-table-wrap">
                {payments.length === 0 ? (
                  <div className="scc-empty">No payment records found for this dealer&apos;s orders.</div>
                ) : (
                  <table className="scc-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Order</th>
                        <th>Method</th>
                        <th className="is-num">Amount</th>
                        <th>Status</th>
                        <th>Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {p.createdAt.toLocaleString("en-GB", {
                              timeZone: "Africa/Nairobi",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td>{p.kind === "ADVANCE" ? p.reference ?? "Advance payment" : p.order?.reference ?? "—"}</td>
                          <td>{p.method === "MPESA_CODE" ? "M-PESA" : "Manual"}</td>
                          <td className="is-num">{formatKes(p.amount)}</td>
                          <td>{p.status}</td>
                          <td>{p.bankReference || p.mpesaCode || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : null}

            {section === "orders" ? (
              <div className="scc-table-wrap">
                {fundedOrders.length === 0 ? (
                  <div className="scc-empty">No credit-funded orders for this dealer yet.</div>
                ) : (
                  <table className="scc-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Order</th>
                        <th>Order status</th>
                        <th className="is-num">Credit allocated</th>
                        <th>Allocation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fundedOrders.map((o) => (
                        <tr key={o.id}>
                          <td>
                            {new Date(o.createdAt).toLocaleString("en-GB", {
                              timeZone: "Africa/Nairobi",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </td>
                          <td>
                            <Link href={`/intelligence/retail/orders/${o.orderId}`}>{o.orderReference}</Link>
                          </td>
                          <td>{o.orderStatus}</td>
                          <td className="is-num is-avail">{formatKes(o.amount)}</td>
                          <td>{o.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
