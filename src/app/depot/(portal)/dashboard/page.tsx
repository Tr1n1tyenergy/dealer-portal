import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FileText,
  Fuel,
  Layers,
  MessageSquare,
  Package,
  Ticket,
  Truck,
  Zap,
} from "lucide-react";
import { depotOrderScope } from "@/lib/access";
import {
  DEPOT_ACTIVE_SCOPE,
  DEPOT_BOOKED_OR_LOADING,
  DEPOT_IN_TRANSIT,
  DEPOT_NEEDS_ATTENTION,
  depotStageLabel,
  depotStageTone,
} from "@/lib/depots/home";
import { resolveActorDepot, warehouseKeyForDepotCode } from "@/lib/depots/catalog";
import { EPRA_TEMP_PRICES_BY_WAREHOUSE } from "@/lib/integrations/odoo/epra-temp-prices";
import { prisma } from "@/lib/prisma";
import { formatLitres, greetingForHour } from "@/lib/retail/staff-home";
import { stationDisplayName } from "@/lib/stations/display";
import { requireDepot } from "@/lib/session";
import { nairobiParts } from "@/lib/time/nairobi";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/depot/depot-home.css";

export default async function DepotDashboardPage() {
  const session = await requireDepot();
  const depot = await resolveActorDepot(session.user.depotId);
  const scope = depotOrderScope(session.user);
  const { hour } = nairobiParts(new Date());
  const greeting = greetingForHour(hour);
  const firstName =
    session.user.firstName?.trim() ||
    session.user.name?.trim()?.split(/\s+/)[0] ||
    "Depot Manager";
  const depotName = depot?.name ?? "your depot";

  const orders = await prisma.dealerOrder.findMany({
    where: { status: { in: DEPOT_ACTIVE_SCOPE }, ...scope },
    include: {
      station: { select: { name: true, tradingName: true } },
      dealerOrganization: { select: { name: true } },
      lines: { select: { product: true, quantityLitres: true } },
    },
    orderBy: { updatedAt: "asc" },
  });

  const awaiting = orders.filter((o) => DEPOT_BOOKED_OR_LOADING.includes(o.status));
  const inTransit = orders.filter((o) => DEPOT_IN_TRANSIT.includes(o.status));
  const notInTransit = awaiting;
  const attention = orders
    .filter((o) => DEPOT_NEEDS_ATTENTION.includes(o.status))
    .slice(0, 8);

  const whKey = depot ? warehouseKeyForDepotCode(depot.code) : null;
  const epra = whKey ? EPRA_TEMP_PRICES_BY_WAREHOUSE[whKey] : null;

  const chart = [
    { key: "loading", label: "At Depot (Loading)", count: awaiting.length, color: "#FFCC00" },
    { key: "transit", label: "In Transit", count: inTransit.length, color: "#3551A5" },
    {
      key: "delivered",
      label: "Delivered",
      count: orders.filter((o) => o.status === "DELIVERED" || o.status === "CLOSED").length,
      color: "#22c55e",
    },
  ];
  const chartSum = chart.reduce((s, c) => s + c.count, 0);
  const chartTotal = chartSum || 1;

  let angle = 0;
  const slices = chart
    .filter((c) => c.count > 0)
    .map((c) => {
      const sweep = (c.count / chartTotal) * 360;
      const start = angle;
      angle += sweep;
      return { ...c, start, sweep };
    });

  function polar(cx: number, cy: number, r: number, deg: number) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function arcPath(start: number, sweep: number) {
    if (sweep >= 359.9) {
      return `M 60 10 A 50 50 0 1 1 59.9 10 Z`;
    }
    const s = polar(60, 60, 50, start);
    const e = polar(60, 60, 50, start + sweep);
    const large = sweep > 180 ? 1 : 0;
    return `M 60 60 L ${s.x} ${s.y} A 50 50 0 ${large} 1 ${e.x} ${e.y} Z`;
  }

  const kpis = [
    {
      key: "awaiting",
      href: "/depot/orders?stage=loading",
      label: "Awaiting Loading",
      value: awaiting.length,
      meta: "Booked and ready for loading.",
      tone: "gold" as const,
      accent: true,
      Icon: Package,
    },
    {
      key: "transit",
      href: "/depot/orders?stage=transit",
      label: "Orders in Transit",
      value: inTransit.length,
      meta: "Trucks on the way to stations.",
      tone: "blue" as const,
      accent: false,
      Icon: Truck,
    },
    {
      key: "not-transit",
      href: "/depot/orders?stage=loading",
      label: "Orders Not in Transit",
      value: notInTransit.length,
      meta: "Payment confirmed, pending loading.",
      tone: "lavender" as const,
      accent: false,
      Icon: ClipboardList,
    },
    {
      key: "total",
      href: "/depot/orders",
      label: "Total Assigned Orders",
      value: orders.length,
      meta: `All orders for ${depot?.name ?? "this depot"}.`,
      tone: "green" as const,
      accent: false,
      Icon: Layers,
    },
  ];

  const quickActions = [
    { key: "orders", href: "/depot/orders", label: "View All Orders", accent: true, Icon: Package },
    {
      key: "docs",
      href: "/depot/orders?stage=loading",
      label: "Check Documents",
      accent: false,
      Icon: FileText,
    },
    {
      key: "ticket",
      href: "/depot/support?section=new",
      label: "Raise a Ticket",
      accent: false,
      Icon: Ticket,
    },
    {
      key: "message",
      href: "/depot/messaging",
      label: "Send a Message",
      accent: false,
      Icon: MessageSquare,
    },
  ];

  return (
    <div className="dp-home">
      <header className="sh-hero dp-home__hero" aria-label="Depot dashboard hero">
        <div className="sh-hero__text">
          <div className="sh-hero__eyebrow">Depot &amp; Operations</div>
          <h1>
            {greeting}, {firstName}
          </h1>
          <p>Here&apos;s what&apos;s happening at {depotName} today.</p>
        </div>
      </header>

      <div className="dp-home__shell">
        <section className="dp-home__kpis" aria-label="Depot operational KPIs">
          {kpis.map((k) => (
            <Link
              key={k.key}
              href={k.href}
              className={`dp-home__kpi${k.accent ? " is-accent" : ""}`}
            >
              <span className={`dp-home__kpi-ico dp-home__kpi-ico--${k.tone}`} aria-hidden>
                <k.Icon size={28} strokeWidth={1.85} />
              </span>
              <span className="dp-home__kpi-body">
                <span className="dp-home__kpi-label">{k.label}</span>
                <span className="dp-home__kpi-value">{k.value}</span>
                <span className="dp-home__kpi-meta">{k.meta}</span>
              </span>
              <ChevronRight className="dp-home__kpi-go" size={18} aria-hidden />
            </Link>
          ))}
        </section>

        <div className="dp-home__workspace">
          <div className="dp-home__left">
            <section className="dp-home__card dp-home__card--attention">
              <header className="dp-home__card-head">
                <div className="dp-home__card-title">
                  <span className="dp-home__card-ico dp-home__card-ico--warn" aria-hidden>
                    <AlertTriangle size={22} strokeWidth={2} />
                  </span>
                  <div>
                    <h2>Needs Your Attention</h2>
                    <p>Orders at the booked or loading stage that require your action.</p>
                  </div>
                </div>
                <Link href="/depot/orders" className="dp-home__card-link">
                  View all orders <ArrowRight size={14} aria-hidden />
                </Link>
              </header>

              {attention.length === 0 ? (
                <p className="dp-home__empty">No orders need depot action right now.</p>
              ) : (
                <div className="dp-home__table-shell">
                  <table className="dp-home__table">
                    <colgroup>
                      <col style={{ width: "16%" }} />
                      <col style={{ width: "13.5%" }} />
                      <col style={{ width: "10%" }} />
                      <col style={{ width: "13.5%" }} />
                      <col style={{ width: "11.5%" }} />
                      <col style={{ width: "17.5%" }} />
                      <col style={{ width: "18%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th scope="col">Order Ref</th>
                        <th scope="col">Dealer</th>
                        <th scope="col">Station</th>
                        <th scope="col">Products</th>
                        <th scope="col">Quantity</th>
                        <th scope="col">Stage</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attention.map((order) => {
                        const litres = order.lines.reduce((s, l) => s + l.quantityLitres, 0);
                        const products = [...new Set(order.lines.map((l) => l.product))];
                        const station = stationDisplayName(order.station);
        return (
                          <tr key={order.id}>
                            <td>
                              <Link href={`/depot/orders/${order.id}`} className="dp-home__ref">
                                {order.reference}
                              </Link>
                            </td>
                            <td>{order.dealerOrganization.name}</td>
                            <td>{station}</td>
                            <td>
                              <span className="dp-home__products">
                                {products.map((p) => (
                                  <em key={p} className={`dp-pill dp-pill--${p.toLowerCase()}`}>
                                    {p}
                                  </em>
                                ))}
                              </span>
                            </td>
                            <td className="dp-home__qty">{formatLitres(litres)}</td>
                            <td>
                              <span className={`dp-stage dp-stage--${depotStageTone(order.status)}`}>
                                {depotStageLabel(order.status)}
                              </span>
                            </td>
                            <td>
                              <Link href={`/depot/orders/${order.id}`} className="dp-home__open">
                                <span>Open Order</span>
                                <ArrowRight size={14} aria-hidden />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="dp-home__card dp-home__card--actions">
              <header className="dp-home__card-head">
                <div className="dp-home__card-title">
                  <span className="dp-home__card-ico dp-home__card-ico--warn" aria-hidden>
                    <Zap size={22} strokeWidth={2} />
                  </span>
                <div>
                    <h2>Quick Actions</h2>
                    <p>Common tasks for depot operations.</p>
                  </div>
                </div>
              </header>
              <div className="dp-home__qa">
                {quickActions.map((a) => (
                  <Link
                    key={a.key}
                    href={a.href}
                    className={`dp-home__qa-btn${a.accent ? " is-accent" : ""}`}
                  >
                    <a.Icon size={18} strokeWidth={2} aria-hidden />
                    <span>{a.label}</span>
                    <ChevronRight size={15} aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          </div>

          <aside className="dp-home__right">
            <section className="dp-home__card dp-home__card--epra">
              <header className="dp-home__card-head">
                <div className="dp-home__card-title">
                  <span className="dp-home__card-ico dp-home__card-ico--blue" aria-hidden>
                    <Fuel size={20} strokeWidth={2} />
                  </span>
                  <div>
                    <h2>EPRA Prices (KES/L)</h2>
                  </div>
                </div>
              </header>
              {epra ? (
                <dl className="dp-home__epra">
                  <div>
                    <dt>PMS (Super)</dt>
                    <dd>{epra.pms.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>AGO (Diesel)</dt>
                    <dd>{epra.ago.toFixed(2)}</dd>
                  </div>
                  <p className="dp-home__epra-foot">
                    <CalendarDays size={14} strokeWidth={2} aria-hidden />
                    <span>
                      Effective: {epra.periodFrom} – {epra.periodTo} · {epra.epraTown}
                    </span>
                  </p>
                </dl>
              ) : (
                <p className="dp-home__empty">EPRA prices are unavailable for this depot.</p>
              )}
          </section>

            <section className="dp-home__card dp-home__card--status">
              <header className="dp-home__card-head">
                <div className="dp-home__card-title">
                  <span className="dp-home__card-ico dp-home__card-ico--blue" aria-hidden>
                    <Activity size={20} strokeWidth={2} />
                  </span>
                  <div>
                    <h2>Order Status Overview</h2>
                  </div>
                </div>
              </header>
              <div className="dp-home__donut">
                <div className="dp-home__donut-chart" aria-hidden>
                  <svg viewBox="0 0 120 120" className="dp-home__donut-svg">
                    {slices.length === 0 ? (
                      <circle cx="60" cy="60" r="50" fill="#e2e8f0" />
                    ) : (
                      slices.map((s) => (
                        <path key={s.key} d={arcPath(s.start, s.sweep)} fill={s.color} />
                      ))
                    )}
                    <circle cx="60" cy="60" r="30" fill="#fff" />
                    <text x="60" y="55" textAnchor="middle" className="dp-home__donut-n">
                      {orders.length}
                    </text>
                    <text x="60" y="72" textAnchor="middle" className="dp-home__donut-l">
                      Orders
                    </text>
                  </svg>
                </div>
                <ul className="dp-home__donut-legend">
                  {chart.map((c) => {
                    const pct = chartSum === 0 ? 0 : Math.round((c.count / chartTotal) * 100);
                    const stage =
                      c.key === "loading" ? "loading" : c.key === "transit" ? "transit" : "delivered";
                    return (
                      <li key={c.key}>
                        <Link href={`/depot/orders?stage=${stage}`}>
                          <i style={{ background: c.color }} aria-hidden />
                          <span className="dp-home__donut-label">{c.label}</span>
                          <strong>{c.count}</strong>
                          <em>{pct}%</em>
                        </Link>
                      </li>
        );
      })}
                </ul>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
