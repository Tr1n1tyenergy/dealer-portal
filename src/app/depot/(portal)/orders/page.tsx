import type { DealerOrderStatus, Prisma } from "@prisma/client";
import { depotOrderScope } from "@/lib/access";
import {
  DEPOT_BOOKED_OR_LOADING,
  DEPOT_DELIVERED,
  DEPOT_IN_TRANSIT,
  depotStageLabel,
  depotStageTone,
} from "@/lib/depots/home";
import { resolveActorDepot } from "@/lib/depots/catalog";
import {
  DepotOrdersWorkspace,
  type DepotOrderRow,
  type DepotOrdersStage,
} from "@/components/depot/depot-orders-workspace";
import { formatKes } from "@/lib/orders/money";
import { prisma } from "@/lib/prisma";
import { formatLitres } from "@/lib/retail/staff-home";
import { requireDepot } from "@/lib/session";
import { stationDisplayName } from "@/lib/stations/display";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/depot/depot-orders.css";

function statusesFor(stage: DepotOrdersStage): DealerOrderStatus[] | null {
  if (stage === "booked") return ["DEPOT_DOCS_RECEIVED"];
  if (stage === "loading") return ["RELEASED_TO_DEPOT", "LOADING", "LOADED", "DEPOT_DOCS_RECEIVED"];
  if (stage === "transit") return [...DEPOT_IN_TRANSIT];
  if (stage === "delivered") return [...DEPOT_DELIVERED];
  return null;
}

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

function kesPlain(amount: string | null | undefined): string {
  const full = formatKes(amount);
  if (full === "—") return "—";
  return full.replace(/^KES\s+/, "");
}

export default async function DepotOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; q?: string; period?: string; dealer?: string }>;
}) {
  const session = await requireDepot();
  const depot = await resolveActorDepot(session.user.depotId);
  const params = await searchParams;
  const stage = (["all", "booked", "loading", "transit", "delivered"].includes(params.stage ?? "")
    ? params.stage
    : "all") as DepotOrdersStage;
  const q = (params.q ?? "").trim();
  const period = ["all", "7d", "30d", "90d", "year"].includes(params.period ?? "")
    ? (params.period as string)
    : "all";
  const dealerId = (params.dealer ?? "").trim();
  const scope = depotOrderScope(session.user);
  const stageStatuses = statusesFor(stage);
  const since = periodSince(period);

  const where: Prisma.DealerOrderWhereInput = {
    ...scope,
    ...(stageStatuses ? { status: { in: stageStatuses } } : {}),
    ...(dealerId ? { dealerOrganizationId: dealerId } : {}),
    ...(since ? { createdAt: { gte: since } } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: "insensitive" } },
            { dealerOrganization: { name: { contains: q, mode: "insensitive" } } },
            { station: { name: { contains: q, mode: "insensitive" } } },
            { station: { tradingName: { contains: q, mode: "insensitive" } } },
            { truckRegistration: { contains: q, mode: "insensitive" } },
            { transports: { some: { truckPlate: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };

  const [orders, counts, dealerRows] = await Promise.all([
    prisma.dealerOrder.findMany({
      where,
      include: {
        dealerOrganization: { select: { id: true, name: true } },
        station: { select: { name: true, tradingName: true } },
        lines: true,
        transports: { orderBy: { position: "asc" }, select: { truckPlate: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    prisma.dealerOrder.groupBy({
      by: ["status"],
      where: { ...scope },
      _count: { _all: true },
    }),
    prisma.dealerOrder.findMany({
      where: { ...scope },
      select: {
        dealerOrganization: { select: { id: true, name: true } },
      },
      distinct: ["dealerOrganizationId"],
      orderBy: { dealerOrganization: { name: "asc" } },
      take: 200,
    }),
  ]);

  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<
    string,
    number
  >;
  const total = counts.reduce((s, c) => s + c._count._all, 0);
  const booked = byStatus.DEPOT_DOCS_RECEIVED ?? 0;
  const loading = DEPOT_BOOKED_OR_LOADING.reduce((s, st) => s + (byStatus[st] ?? 0), 0);
  const transit = DEPOT_IN_TRANSIT.reduce((s, st) => s + (byStatus[st] ?? 0), 0);
  const delivered = DEPOT_DELIVERED.reduce((s, st) => s + (byStatus[st] ?? 0), 0);

  const kpis = [
    { key: "all" as const, label: "Total Orders", value: total, tone: "neutral" as const },
    { key: "booked" as const, label: "Booked", value: booked, tone: "gold" as const },
    { key: "loading" as const, label: "Loading", value: loading, tone: "blue" as const },
    { key: "transit" as const, label: "On the Way", value: transit, tone: "green" as const },
    { key: "delivered" as const, label: "Delivered", value: delivered, tone: "green" as const },
  ];

  const rows: DepotOrderRow[] = orders.map((order) => {
    const products = order.lines.map((l) => ({
      product: l.product,
      quantityLabel: formatLitres(l.quantityLitres),
    }));
    const productsSummary = products
      .map((p) => `${p.product} (${p.quantityLabel})`)
      .join(", ");
    const createdLabel = order.createdAt.toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Nairobi",
    });
    return {
      id: order.id,
      reference: order.reference,
      status: order.status,
      stageLabel: depotStageLabel(order.status),
      stageTone: depotStageTone(order.status),
      dealerName: order.dealerOrganization.name,
      dealerId: order.dealerOrganization.id,
      stationName: stationDisplayName(order.station),
      products,
      productsSummary: productsSummary || "—",
      valueLabel: formatKes(order.amountDue),
      valuePlain: kesPlain(order.amountDue),
      createdLabel,
      createdAtMs: order.createdAt.getTime(),
    };
  });

  const dealers = dealerRows
    .map((r) => r.dealerOrganization)
    .filter((d): d is { id: string; name: string } => Boolean(d))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <DepotOrdersWorkspace
      depotName={depot?.name ?? "your depot"}
      kpis={kpis}
      orders={rows}
      dealers={dealers}
      initialStage={stage}
      initialQ={q}
      initialPeriod={period}
      initialDealer={dealerId}
    />
  );
}
