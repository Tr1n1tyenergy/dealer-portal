import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FolderOpen,
  HelpCircle,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Ticket,
} from "lucide-react";
import { resolveActorDepot } from "@/lib/depots/catalog";
import { canUser } from "@/lib/permissions";
import { DEPOT_SUPPORT_SECTION_PERMS } from "@/lib/permissions/support-sections";
import { requireDepot } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { createTicket } from "@/lib/support/service";
import {
  DEPARTMENT_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  SUPPORT_DEPARTMENTS,
  SUPPORT_PRIORITIES,
  type SupportStatus,
} from "@/lib/support/constants";
import { DEPOT_FAQ_ENTRIES } from "@/lib/support/depot-faq";
import { SUPPORT_CONTACT } from "@/components/dealer/support-card";
import { PendingSubmit } from "@/components/staff/pending-submit";
import { cn } from "@/lib/utils";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/depot/depot-home.css";
import "@/app/depot/depot-support.css";

async function raiseDepotTicket(formData: FormData) {
  "use server";
  const session = await requireDepot();
  const depot = await resolveActorDepot(session.user.depotId);
  if (!depot) throw new Error("No depot assigned to this account.");
  await createTicket({
    origin: "DEPOT",
    depotId: depot.id,
    dealerOrganizationId: null,
    createdById: session.user.id,
    subject: String(formData.get("subject") || ""),
    description: String(formData.get("description") || ""),
    department: String(formData.get("department") || "OPERATIONS"),
    priority: String(formData.get("priority") || "MEDIUM"),
    relatedOrderId: String(formData.get("relatedOrderId") || "").trim() || null,
    uploads: [],
  });
  revalidatePath("/depot/support");
}

type Section = "tickets" | "new" | "faq" | "contact";

const PERIODS = [
  { key: "all", label: "All time" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "year", label: "This year" },
] as const;

function periodSince(period: string): Date | null {
  const now = Date.now();
  if (period === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (period === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (period === "90d") return new Date(now - 90 * 24 * 60 * 60 * 1000);
  if (period === "year") {
    const d = new Date();
    return new Date(d.getFullYear(), 0, 1);
  }
  return null;
}

function hrefFor(opts: {
  section?: Section;
  status?: string;
  q?: string;
  category?: string;
  period?: string;
}) {
  const params = new URLSearchParams();
  if (opts.section && opts.section !== "tickets") params.set("section", opts.section);
  if (opts.status && opts.status !== "ALL") params.set("status", opts.status);
  if (opts.q?.trim()) params.set("q", opts.q.trim());
  if (opts.category) params.set("category", opts.category);
  if (opts.period && opts.period !== "all") params.set("period", opts.period);
  const qs = params.toString();
  return qs ? `/depot/support?${qs}` : "/depot/support";
}

function formatStamp(at: Date) {
  return at.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });
}

export default async function DepotSupportPage({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    status?: string;
    q?: string;
    category?: string;
    period?: string;
  }>;
}) {
  const session = await requireDepot();
  const depot = await resolveActorDepot(session.user.depotId);
  const params = await searchParams;
  const isInternalStaff = session.user.accountType === "INTERNAL";
  const allowedSections: Section[] = (() => {
    if (!isInternalStaff) return ["new", "tickets", "faq", "contact"];
    const allowed = (["new", "tickets", "faq", "contact"] as const).filter((key) =>
      canUser(session.user, DEPOT_SUPPORT_SECTION_PERMS[key], "view"),
    );
    return allowed.length ? [...allowed] : ["tickets"];
  })();
  const requested: Section =
    params.section === "new" || params.section === "faq" || params.section === "contact"
      ? params.section
      : "tickets";
  const section: Section = allowedSections.includes(requested) ? requested : allowedSections[0];
  const statusFilter = (params.status || "ALL").toUpperCase();
  const q = (params.q || "").trim();
  const category = (params.category || "").trim().toUpperCase();
  const period = ["all", "7d", "30d", "90d", "year"].includes(params.period ?? "")
    ? (params.period as string)
    : "all";
  const since = periodSince(period);

  const orders = depot
    ? await prisma.dealerOrder.findMany({
        where: { depotId: depot.id },
        orderBy: { createdAt: "desc" },
        take: 40,
        select: { id: true, reference: true },
      })
    : [];

  const ticketWhere = depot
    ? {
        OR: [{ createdById: session.user.id }, { depotId: depot.id }],
      }
    : { createdById: session.user.id };

  const tickets = await prisma.supportTicket.findMany({
    where: ticketWhere,
    orderBy: { updatedAt: "desc" },
    take: 80,
  });

  const counts = {
    total: tickets.length,
    open: tickets.filter((t) => t.status === "OPEN").length,
    inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
    underReview: tickets.filter((t) => t.status === "AWAITING_RESPONSE").length,
    resolved: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
  };

  const filtered = tickets.filter((t) => {
    if (statusFilter === "RESOLVED") {
      if (t.status !== "RESOLVED" && t.status !== "CLOSED") return false;
    } else if (statusFilter !== "ALL" && t.status !== statusFilter) {
      return false;
    }
    if (category && t.department !== category) return false;
    if (since && t.createdAt < since) return false;
    if (!q) return true;
    const hay = `${t.reference} ${t.subject} ${t.department} ${DEPARTMENT_LABELS[t.department] ?? ""}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  const statusTabs: { key: string; label: string; count: number }[] = [
    { key: "ALL", label: "All Tickets", count: counts.total },
    { key: "OPEN", label: "Open", count: counts.open },
    { key: "IN_PROGRESS", label: "In Progress", count: counts.inProgress },
    { key: "AWAITING_RESPONSE", label: "Under Review", count: counts.underReview },
    { key: "RESOLVED", label: "Resolved", count: counts.resolved },
  ];

  const kpis = [
    { key: "total", label: "Total Tickets", value: counts.total, tone: "gold" as const, Icon: Ticket },
    { key: "open", label: "Open", value: counts.open, tone: "gold" as const, Icon: FolderOpen },
    { key: "progress", label: "In Progress", value: counts.inProgress, tone: "blue" as const, Icon: RefreshCw },
    { key: "review", label: "Under Review", value: counts.underReview, tone: "lavender" as const, Icon: Clock3 },
    { key: "resolved", label: "Resolved", value: counts.resolved, tone: "green" as const, Icon: CheckCircle2 },
  ];

  return (
    <div className="dp-support">
      <header className="so-hero" aria-label="Support hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Support Centre</div>
          <h1>My Tickets</h1>
          <p>Get help with orders, loading, truck release, documents, or depot operations.</p>
        </div>
      </header>

      <div className="dp-support__shell">
        <section className="dp-support__kpis" aria-label="Ticket statistics">
          {kpis.map((kpi, index) => (
            <div
              key={kpi.key}
              className={cn("dp-support__kpi", index === 0 && "is-accent")}
            >
              <span className={`dp-support__kpi-ico dp-support__kpi-ico--${kpi.tone}`} aria-hidden>
                <kpi.Icon size={26} strokeWidth={1.85} />
              </span>
              <span className="dp-support__kpi-text">
                <span className="dp-support__kpi-label">{kpi.label}</span>
                <span className="dp-support__kpi-value">{kpi.value}</span>
              </span>
            </div>
          ))}
        </section>

        <div className="dp-support__grid">
          <aside className="dp-support__nav" aria-label="Support navigation">
            {allowedSections.includes("new") ? (
              <Link href={hrefFor({ section: "new" })} className="dp-support__nav-raise">
                <Plus size={16} strokeWidth={2.4} aria-hidden />
                Raise a New Ticket
              </Link>
            ) : null}
            {allowedSections.includes("tickets") ? (
              <Link
                href={hrefFor({})}
                className={cn("dp-support__nav-item", section === "tickets" && "is-active")}
              >
                <Ticket size={16} strokeWidth={2} aria-hidden />
                <span>My Tickets ({counts.total})</span>
              </Link>
            ) : null}
            {allowedSections.includes("faq") ? (
              <Link
                href={hrefFor({ section: "faq" })}
                className={cn("dp-support__nav-item", section === "faq" && "is-active")}
              >
                <HelpCircle size={16} strokeWidth={2} aria-hidden />
                <span>Frequently Asked Questions</span>
              </Link>
            ) : null}
            {allowedSections.includes("contact") ? (
              <Link
                href={hrefFor({ section: "contact" })}
                className={cn("dp-support__nav-item", section === "contact" && "is-active")}
              >
                <Phone size={16} strokeWidth={2} aria-hidden />
                <span>Contact Trinity</span>
              </Link>
            ) : null}
          </aside>

          <section className="dp-support__main">
            {section === "new" ? (
              <>
                <h2>Raise a New Ticket</h2>
                <p className="dp-support__hint">
                  Tickets are linked to {depot?.name ?? "your depot"} and appear for Trinity staff.
                </p>
                <form action={raiseDepotTicket} className="dp-support__form">
                  <label>
                    Subject
                    <input
                      name="subject"
                      required
                      minLength={4}
                      maxLength={120}
                      placeholder="e.g. Loading order not available"
                    />
                  </label>
                  <label>
                    Department
                    <select name="department" defaultValue="OPERATIONS">
                      {SUPPORT_DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {DEPARTMENT_LABELS[d] ?? d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Priority
                    <select name="priority" defaultValue="MEDIUM">
                      {SUPPORT_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p] ?? p}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Related order (optional)
                    <select name="relatedOrderId" defaultValue="">
                      <option value="">None</option>
                      {orders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.reference}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Description
                    <textarea
                      name="description"
                      required
                      minLength={10}
                      rows={5}
                      placeholder="Describe the issue…"
                    />
                  </label>
                  <PendingSubmit className="dp-support__submit" pendingLabel="Submitting…">
                    Submit Ticket
                  </PendingSubmit>
                </form>
              </>
            ) : null}

            {section === "tickets" ? (
              <>
                <header className="dp-support__list-head">
                  <div>
                    <h2>My Tickets ({counts.total})</h2>
                    <p className="dp-support__hint">
                      All your support requests and their current status.
                    </p>
                  </div>
                  <form className="dp-support__search" method="get">
                    {statusFilter !== "ALL" ? (
                      <input type="hidden" name="status" value={statusFilter} />
                    ) : null}
                    {category ? <input type="hidden" name="category" value={category} /> : null}
                    {period !== "all" ? <input type="hidden" name="period" value={period} /> : null}
                    <span className="dp-support__search-field">
                      <Search size={15} aria-hidden />
                      <input
                        type="search"
                        name="q"
                        defaultValue={q}
                        placeholder="Search by ticket no., subject or category..."
                        aria-label="Search tickets"
                      />
                    </span>
                  </form>
                </header>

                <div className="dp-support__tabs" role="tablist" aria-label="Ticket status filters">
                  {statusTabs.map((tab) => (
                    <Link
                      key={tab.key}
                      href={hrefFor({
                        status: tab.key,
                        q,
                        category,
                        period,
                      })}
                      className={cn("dp-support__tab", statusFilter === tab.key && "is-active")}
                      role="tab"
                      aria-selected={statusFilter === tab.key}
                    >
                      {tab.label} ({tab.count})
                    </Link>
                  ))}
                </div>

                <form className="dp-support__filters" method="get">
                  {statusFilter !== "ALL" ? (
                    <input type="hidden" name="status" value={statusFilter} />
                  ) : null}
                  {q ? <input type="hidden" name="q" value={q} /> : null}
                  <label className="dp-support__field">
                    <span>Category</span>
                    <span className="dp-support__control">
                      <select name="category" defaultValue={category} aria-label="Category">
                        <option value="">All Categories</option>
                        {SUPPORT_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {DEPARTMENT_LABELS[d] ?? d}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} aria-hidden />
                    </span>
                  </label>
                  <label className="dp-support__field">
                    <span>Date Range</span>
                    <span className="dp-support__control">
                      <CalendarDays size={15} aria-hidden />
                      <select name="period" defaultValue={period} aria-label="Date range">
                        {PERIODS.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} aria-hidden />
                    </span>
                  </label>
                  <button type="submit" className="dp-support__apply">
                    Apply
                  </button>
                  <Link href={hrefFor({})} className="dp-support__clear">
                    Clear
                  </Link>
                </form>

                <div className="dp-support__table-wrap">
                  <table className="dp-support__table">
                    <colgroup>
                      <col style={{ width: "12%" }} />
                      <col style={{ width: "24%" }} />
                      <col style={{ width: "14%" }} />
                      <col style={{ width: "14%" }} />
                      <col style={{ width: "14%" }} />
                      <col style={{ width: "12%" }} />
                      <col style={{ width: "10%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th scope="col">Ticket No.</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Category</th>
                        <th scope="col">Raised On</th>
                        <th scope="col">Last Updated</th>
                        <th scope="col">Status</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="dp-support__empty">
                            <span className="dp-support__empty-ico" aria-hidden>
                              <Ticket size={22} strokeWidth={1.8} />
                            </span>
                            <strong>
                              {tickets.length === 0
                                ? "No support tickets yet"
                                : "No support tickets match this view"}
                            </strong>
                            <span>
                              {tickets.length === 0
                                ? "Submitted tickets will appear here with their live status."
                                : "Try clearing filters or adjusting your search."}
                            </span>
                            {tickets.length === 0 ? (
                              <Link href={hrefFor({ section: "new" })} className="dp-support__empty-cta">
                                <Plus size={14} aria-hidden /> Raise a Ticket
                              </Link>
                            ) : (
                              <Link href={hrefFor({})} className="dp-support__empty-cta dp-support__empty-cta--ghost">
                                Clear filters
                              </Link>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filtered.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <Link
                                href={`/depot/support/tickets/${t.id}`}
                                className="dp-support__ref"
                              >
                                {t.reference}
                              </Link>
                            </td>
                            <td>{t.subject}</td>
                            <td>
                              <span className="dp-support__cat">
                                {DEPARTMENT_LABELS[t.department] ?? t.department}
                              </span>
                            </td>
                            <td>{formatStamp(t.createdAt)}</td>
                            <td>{formatStamp(t.updatedAt)}</td>
                            <td>
                              <span className={`dp-support__badge dp-support__badge--${statusTone(t.status)}`}>
                                {statusLabel(t.status)}
                              </span>
                            </td>
                            <td>
                              <Link
                                href={`/depot/support/tickets/${t.id}`}
                                className="dp-support__view"
                              >
                                <span>View</span>
                                <ArrowRight size={13} aria-hidden />
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}

            {section === "faq" ? (
              <>
                <h2>
                  <HelpCircle size={18} aria-hidden /> Frequently Asked Questions
                </h2>
                <ul className="dp-support__faq">
                  {DEPOT_FAQ_ENTRIES.map((faq) => (
                    <li key={faq.id}>
                      <strong>{faq.question}</strong>
                      <p>{faq.answer}</p>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {section === "contact" ? (
              <>
                <h2>Contact Trinity</h2>
                <p className="dp-support__hint">
                  Reach the operations desk when tickets need escalation.
                </p>
                <ul className="dp-support__contact">
                  <li>
                    <Mail size={16} aria-hidden />
                    <a href={`mailto:${SUPPORT_CONTACT.email}`}>{SUPPORT_CONTACT.email}</a>
                  </li>
                  {SUPPORT_CONTACT.phones.map((phone) => (
                    <li key={phone}>
                      <Phone size={16} aria-hidden />
                      <a href={`tel:${phone.replace(/\s+/g, "")}`}>{phone}</a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>

          <div className="dp-support__side">
            <aside className="dp-support__side-card">
              <header className="dp-support__side-head">
                <span className="dp-support__side-ico" aria-hidden>
                  <Ticket size={18} strokeWidth={2} />
                </span>
                <h3>Submit a Support Ticket</h3>
              </header>
              <p className="dp-support__hint">
                Get help with orders, loading, truck release, documents, or depot access.
              </p>
              <Link href={hrefFor({ section: "new" })} className="dp-support__nav-raise dp-support__nav-raise--block">
                <Plus size={16} strokeWidth={2.4} aria-hidden />
                Raise a Ticket
              </Link>
            </aside>

            <aside className="dp-support__side-card">
              <h3 className="dp-support__side-title">What Happens Next?</h3>
              <ol className="dp-support__steps">
                <li>
                  <strong>Ticket Submitted</strong>
                  <span>Your request is received and a ticket reference is generated.</span>
                </li>
                <li>
                  <strong>Under Review</strong>
                  <span>Trinity Support reviews and works on it.</span>
                </li>
                <li>
                  <strong>Resolution</strong>
                  <span>We update you and close the ticket once resolved.</span>
                </li>
              </ol>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}

function statusLabel(status: string) {
  if (status === "AWAITING_RESPONSE") return "Under Review";
  if (status === "CLOSED") return "Resolved";
  return STATUS_LABELS[status as SupportStatus] ?? status.replaceAll("_", " ");
}

function statusTone(status: string) {
  if (status === "RESOLVED" || status === "CLOSED") return "green";
  if (status === "IN_PROGRESS") return "blue";
  if (status === "AWAITING_RESPONSE") return "lavender";
  return "yellow";
}
