"use client";

import Link from "next/link";
import { useTrackedRouter } from "@/lib/ui/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Fuel,
  Layers,
  MapPin,
  Package,
  Search,
  Tag,
  Truck,
} from "lucide-react";
import type { DealerOrderStatus } from "@prisma/client";
import { depotOrdersTrackerSteps } from "@/lib/depots/orders-tracker";
import { cn } from "@/lib/utils";
import "@/app/depot/depot-orders.css";

export type DepotOrdersStage = "all" | "booked" | "loading" | "transit" | "delivered";

export type DepotOrderRow = {
  id: string;
  reference: string;
  status: DealerOrderStatus;
  stageLabel: string;
  stageTone: "yellow" | "blue" | "green" | "muted";
  dealerName: string;
  dealerId: string;
  stationName: string;
  products: { product: string; quantityLabel: string }[];
  productsSummary: string;
  valueLabel: string;
  valuePlain: string;
  createdLabel: string;
  createdAtMs: number;
};

export type DepotOrdersKpi = {
  key: DepotOrdersStage;
  label: string;
  value: number;
  tone: "neutral" | "gold" | "blue" | "green";
};

const PERIODS = [
  { key: "all", label: "All time" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "year", label: "This year" },
] as const;

const kpiIcons = {
  all: Layers,
  booked: Package,
  loading: Truck,
  transit: Truck,
  delivered: CheckCircle2,
} as const;

type Props = {
  depotName: string;
  kpis: DepotOrdersKpi[];
  orders: DepotOrderRow[];
  dealers: { id: string; name: string }[];
  initialStage: DepotOrdersStage;
  initialQ: string;
  initialPeriod: string;
  initialDealer: string;
};

function hrefFor(stage: DepotOrdersStage, q: string, period: string, dealer: string) {
  const params = new URLSearchParams();
  if (stage !== "all") params.set("stage", stage);
  if (q.trim()) params.set("q", q.trim());
  if (period && period !== "all") params.set("period", period);
  if (dealer) params.set("dealer", dealer);
  const qs = params.toString();
  return qs ? `/depot/orders?${qs}` : "/depot/orders";
}

export function DepotOrdersWorkspace({
  depotName,
  kpis,
  orders,
  dealers,
  initialStage,
  initialQ,
  initialPeriod,
  initialDealer,
}: Props) {
  const router = useTrackedRouter();
  const [, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState<string | null>(orders[0]?.id ?? null);
  const [q, setQ] = useState(initialQ);
  const [period, setPeriod] = useState(initialPeriod || "all");
  const [dealer, setDealer] = useState(initialDealer);

  useEffect(() => {
    setQ(initialQ);
    setPeriod(initialPeriod || "all");
    setDealer(initialDealer);
  }, [initialQ, initialPeriod, initialDealer]);

  useEffect(() => {
    if (orders.length === 0) {
      setSelectedId(null);
      return;
    }
    setSelectedId((prev) => (prev && orders.some((o) => o.id === prev) ? prev : orders[0].id));
  }, [orders]);

  const selected = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId]
  );

  const tracker = selected ? depotOrdersTrackerSteps(selected.status) : null;

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    startTransition(() => {
      router.push(hrefFor(initialStage, q, period, dealer));
    });
  }

  function clearFilters() {
    setQ("");
    setPeriod("all");
    setDealer("");
    startTransition(() => {
      router.push(hrefFor(initialStage, "", "all", ""));
    });
  }

  return (
    <div className="dp-orders">
      <header className="so-hero" aria-label="Orders hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Orders Management</div>
          <h1>Orders</h1>
          <p>Manage fuel orders, loading, dispatch and deliveries for {depotName}.</p>
        </div>
      </header>

      <div className="so-wrap dp-orders__body">
        <section className="dp-orders__kpis" aria-label="Order stage KPIs">
          {kpis.map((kpi) => {
            const Icon = kpiIcons[kpi.key];
            return (
              <Link
                key={kpi.key}
                href={hrefFor(kpi.key, initialQ, initialPeriod || "all", initialDealer)}
                className={cn("dp-orders__kpi", initialStage === kpi.key && "is-active")}
              >
                <span className={`dp-orders__kpi-ico dp-orders__kpi-ico--${kpi.tone}`} aria-hidden>
                  <Icon size={26} strokeWidth={1.85} />
                </span>
                <span className="dp-orders__kpi-text">
                  <span className="dp-orders__kpi-label">{kpi.label}</span>
                  <span className="dp-orders__kpi-value">{kpi.value}</span>
                </span>
              </Link>
            );
          })}
        </section>

        <div className="dp-orders__grid">
          <section className="dp-orders__main">
            <div className="dp-orders__tabs" role="tablist" aria-label="Order stage filters">
              {kpis.map((kpi) => (
                <Link
                  key={`tab-${kpi.key}`}
                  href={hrefFor(kpi.key, initialQ, initialPeriod || "all", initialDealer)}
                  role="tab"
                  aria-selected={initialStage === kpi.key}
                  className={cn("dp-orders__tab", initialStage === kpi.key && "is-active")}
                >
                  {kpi.key === "all" ? "All Orders" : kpi.label} ({kpi.value})
                </Link>
              ))}
            </div>

            <form className="dp-orders__filters" onSubmit={applyFilters}>
              <label className="dp-orders__field">
                <span>Reporting Period</span>
                <span className="dp-orders__control">
                  <CalendarDays size={15} aria-hidden />
                  <select
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    aria-label="Reporting period"
                  >
                    {PERIODS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden />
                </span>
              </label>

              <label className="dp-orders__field">
                <span>Dealer / Customer</span>
                <span className="dp-orders__control">
                  <select
                    value={dealer}
                    onChange={(e) => setDealer(e.target.value)}
                    aria-label="Dealer or customer"
                  >
                    <option value="">All Dealers</option>
                    {dealers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden />
                </span>
              </label>

              <label className="dp-orders__field dp-orders__field--search">
                <span className="dp-orders__sr">Search</span>
                <span className="dp-orders__control dp-orders__control--search">
                  <Search size={15} aria-hidden />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search by order no., dealer, station or truck..."
                    aria-label="Search orders"
                  />
                </span>
              </label>

              <button type="submit" className="dp-orders__apply">
                Apply
              </button>
              <button type="button" className="dp-orders__clear" onClick={clearFilters}>
                Clear
              </button>
            </form>

            <div className="dp-orders__table-wrap">
              <table className="dp-orders__table">
                <colgroup>
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "15%" }} />
                  <col style={{ width: "14%" }} />
                  <col style={{ width: "21%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "14%" }} />
                  <col style={{ width: "12%" }} />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Order Number</th>
                    <th scope="col">Dealer / Customer</th>
                    <th scope="col">Destination Station</th>
                    <th scope="col">Products &amp; Quantities</th>
                    <th scope="col">Value (KES)</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      className={cn(selectedId === order.id && "is-selected")}
                      tabIndex={0}
                      aria-selected={selectedId === order.id}
                      onClick={() => setSelectedId(order.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(order.id);
                        }
                      }}
                    >
                      <td>
                        <Link
                          href={`/depot/orders/${order.id}`}
                          className="dp-orders__ref"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {order.reference}
                        </Link>
                      </td>
                      <td>{order.dealerName}</td>
                      <td>{order.stationName}</td>
                      <td>
                        <span className="dp-orders__products">
                          {order.products.map((p) => (
                            <span key={`${order.id}-${p.product}`} className="dp-orders__product">
                              <em className={`dp-pill dp-pill--${p.product.toLowerCase()}`}>
                                {p.product}
                              </em>
                              <span>{p.quantityLabel}</span>
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="dp-orders__value">{order.valuePlain}</td>
                      <td>
                        <span className={`dp-stage dp-stage--${order.stageTone}`}>
                          {order.stageLabel}
                        </span>
                      </td>
                      <td>
                        <Link
                          href={`/depot/orders/${order.id}`}
                          className="dp-orders__view"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>View Order</span>
                          <ArrowRight size={13} aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="dp-orders__empty">
                        No orders match this filter for {depotName}.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="dp-orders__track" aria-label="Order tracking">
            <header className="dp-orders__track-head">
              <div className="dp-orders__track-title">
                <span className="dp-orders__track-ico" aria-hidden>
                  <Truck size={20} strokeWidth={2} />
                </span>
                <h2>Order Tracking</h2>
              </div>
              {selected ? (
                <Link href={`/depot/orders/${selected.id}`} className="dp-orders__track-link">
                  View Full Details <ArrowRight size={14} aria-hidden />
                </Link>
              ) : null}
            </header>

            {!selected ? (
              <p className="dp-orders__track-empty">Select an order to preview its tracking status.</p>
            ) : (
              <>
                <div className="dp-orders__track-ref">
                  <strong>{selected.reference}</strong>
                  <span className={`dp-stage dp-stage--${selected.stageTone}`}>
                    {selected.stageLabel}
                  </span>
                </div>

                <ul className="dp-orders__facts">
                  <li>
                    <span className="dp-orders__fact-ico" aria-hidden>
                      <Building2 size={16} />
                    </span>
                    <span>{selected.dealerName}</span>
                  </li>
                  <li>
                    <span className="dp-orders__fact-ico" aria-hidden>
                      <MapPin size={16} />
                    </span>
                    <span>{selected.stationName}</span>
                  </li>
                  <li>
                    <span className="dp-orders__fact-ico" aria-hidden>
                      <CalendarDays size={16} />
                    </span>
                    <span>
                      Order Date: <strong>{selected.createdLabel}</strong>
                    </span>
                  </li>
                  <li>
                    <span className="dp-orders__fact-ico" aria-hidden>
                      <Fuel size={16} />
                    </span>
                    <span>
                      Products: <strong>{selected.productsSummary}</strong>
                    </span>
                  </li>
                  <li>
                    <span className="dp-orders__fact-ico" aria-hidden>
                      <Tag size={16} />
                    </span>
                    <span>
                      Order Value: <strong>{selected.valueLabel}</strong>
                    </span>
                  </li>
                </ul>

                {tracker ? (
                  <ol className="dp-orders__steps" aria-label="Order progress">
                    {tracker.map((step, index) => (
                      <li key={step.key} className={cn(`is-${step.state}`)}>
                        {index > 0 ? (
                          <span
                            className={cn(
                              "dp-orders__steps-line",
                              tracker[index - 1].state === "done" && "is-done"
                            )}
                            aria-hidden
                          />
                        ) : null}
                        <span className="dp-orders__steps-dot" aria-hidden>
                          {step.state === "done" ? <Check size={14} strokeWidth={2.5} /> : index + 1}
                        </span>
                        <span className="dp-orders__steps-label">{step.label}</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
