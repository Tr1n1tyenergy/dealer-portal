/** CSV export of Staff Analytics for a range: totals, median step times, and every order's steps. */
import { formatStockReportDate, nairobiBusinessDate } from "@/lib/stock-reporting/dates";
import { csvEscape } from "@/lib/stock-reporting/records-export";
import { NAIROBI_OFFSET_MS, nairobiParts } from "@/lib/time/nairobi";
import { counted, median, stepDuration, STEPS } from "./figures";
import type { InsightHistory, InsightOrder } from "./live";

export const EXPORT_RANGES = { day: "Today", week: "This week", month: "This month", year: "This year" } as const;
export type ExportRange = keyof typeof EXPORT_RANGES;

/** Nairobi midnight that opens the range: today, this Monday, the 1st, or 1 January. */
export function exportWindowStart(range: ExportRange, now: Date): Date {
  const { year, month, day } = nairobiParts(now);
  const midnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d) - NAIROBI_OFFSET_MS);
  if (range === "year") return midnight(year, 1, 1);
  if (range === "month") return midnight(year, month, 1);
  const daysSinceMonday = range === "week" ? (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7 : 0;
  return midnight(year, month, day - daysSinceMonday);
}

const hours = (ms: number | null) => (ms == null ? "" : (ms / 3_600_000).toFixed(1));
const litres = (o: InsightOrder, product: string) =>
  o.lines.reduce((sum, line) => (line.product === product ? sum + line.quantityLitres : sum), 0);
function nairobiStamp(at: Date) {
  const local = new Date(at.getTime() + NAIROBI_OFFSET_MS).toISOString();
  return `${local.slice(0, 10)} ${local.slice(11, 16)}`;
}

/** Orders placed in [start, now], leaving out drafts, cancelled and rejected ones. */
export function analyticsCsv(orders: InsightOrder[], history: InsightHistory[], start: Date, now: Date, label: string): string {
  const inRange = orders
    .filter((o) => counted(o) && o.createdAt >= start && o.createdAt <= now)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const byOrder = new Map<string, InsightHistory[]>();
  for (const row of history) byOrder.set(row.orderId, [...(byOrder.get(row.orderId) ?? []), row]);
  const rows = inRange.map((o) => ({ o, steps: STEPS.map((step) => stepDuration(byOrder.get(o.id) ?? [], step)) }));

  const value = inRange.reduce((sum, o) => sum + Number(o.amountDue ?? 0), 0);
  const lines = [
    ["Range", label, `${formatStockReportDate(nairobiBusinessDate(start))} – ${formatStockReportDate(nairobiBusinessDate(now))}`],
    ["Orders", String(inRange.length)],
    ["Litres", String(inRange.reduce((sum, o) => sum + litres(o, "PMS") + litres(o, "AGO"), 0))],
    ["PMS litres", String(inRange.reduce((sum, o) => sum + litres(o, "PMS"), 0))],
    ["AGO litres", String(inRange.reduce((sum, o) => sum + litres(o, "AGO"), 0))],
    ["Value KES", value.toFixed(2)],
    [],
    ...STEPS.map((step, i) => [
      `${step.label} (median hours)`,
      hours(median(rows.map((r) => r.steps[i]).filter((ms): ms is number => ms != null))),
    ]),
    [],
    ["Order", "Dealer", "Station", "Status", "PMS litres", "AGO litres", "Value KES", "Submitted (Nairobi)", ...STEPS.map((s) => `${s.label} (hours)`)],
    ...rows.map(({ o, steps }) => [
      o.reference,
      o.dealerName,
      o.stationName,
      o.status,
      String(litres(o, "PMS")),
      String(litres(o, "AGO")),
      o.amountDue ?? "",
      nairobiStamp(o.createdAt),
      ...steps.map(hours),
    ]),
  ];
  return lines.map((cells) => cells.map(csvEscape).join(",")).join("\n") + "\n";
}
