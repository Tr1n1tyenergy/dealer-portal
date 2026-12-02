/** CSV export of Staff Analytics for a range: totals, median step times, and every order's steps. */
import { formatStockReportDate, nairobiBusinessDate } from "@/lib/stock-reporting/dates";
import { csvEscape, sanitizeSpreadsheetText } from "@/lib/stock-reporting/records-export";
import { resolvePeriodBounds } from "@/lib/stock-reporting/staff-reconciliation";
import { statusLabel } from "@/lib/orders/stages";
import { NAIROBI_OFFSET_MS } from "@/lib/time/nairobi";
import { counted, median, stepDuration, STEPS } from "./figures";
import type { InsightHistory, InsightOrder } from "./live";

export const EXPORT_PERIODS = { day: "Day", week: "Week", month: "Month", year: "Year" } as const;
export type ExportPeriod = keyof typeof EXPORT_PERIODS;

/**
 * The day, week (Monday to Sunday), month or year that contains `date` (today when null), as instants.
 * resolvePeriodBounds works in UTC-midnight dates for Nairobi days, so both ends move back 3 hours;
 * the current period stops at `now`.
 */
export function exportPeriod(period: ExportPeriod, date: Date | null, now: Date): { start: Date; end: Date; label: string } {
  const bounds = resolvePeriodBounds({ period, date, now });
  const end = new Date(Math.min(bounds.endExclusive.getTime() - NAIROBI_OFFSET_MS, now.getTime()));
  return { start: new Date(bounds.start.getTime() - NAIROBI_OFFSET_MS), end, label: bounds.label };
}

const hours = (ms: number | null) => (ms == null ? "" : (ms / 3_600_000).toFixed(1));
const litres = (o: InsightOrder, product: string) =>
  o.lines.reduce((sum, line) => (line.product === product ? sum + line.quantityLitres : sum), 0);
function nairobiStamp(at: Date) {
  const local = new Date(at.getTime() + NAIROBI_OFFSET_MS).toISOString();
  return `${local.slice(0, 10)} ${local.slice(11, 16)}`;
}

/** Orders placed in [start, end), leaving out drafts, cancelled and rejected ones. Opens cleanly in Excel. */
export function analyticsCsv(orders: InsightOrder[], history: InsightHistory[], start: Date, end: Date, label: string): string {
  const inRange = orders
    .filter((o) => counted(o) && o.createdAt >= start && o.createdAt < end)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const byOrder = new Map<string, InsightHistory[]>();
  for (const row of history) byOrder.set(row.orderId, [...(byOrder.get(row.orderId) ?? []), row]);
  const rows = inRange.map((o) => ({ o, steps: STEPS.map((step) => stepDuration(byOrder.get(o.id) ?? [], step)) }));

  const value = inRange.reduce((sum, o) => sum + Number(o.amountDue ?? 0), 0);
  const lines = [
    // end is exclusive (midnight after the last day), so the last day shown is a millisecond earlier
    ["Range", label, `${formatStockReportDate(nairobiBusinessDate(start))} – ${formatStockReportDate(nairobiBusinessDate(new Date(end.getTime() - 1)))}`],
    ["Orders", String(inRange.length)],
    ["Litres", String(inRange.reduce((sum, o) => sum + litres(o, "PMS") + litres(o, "AGO"), 0))],
    ["PMS litres", String(inRange.reduce((sum, o) => sum + litres(o, "PMS"), 0))],
    ["AGO litres", String(inRange.reduce((sum, o) => sum + litres(o, "AGO"), 0))],
    ["Value KES", value.toFixed(2)],
    [],
    ...STEPS.map((step, i) => [
      `${step.label} (median hours, orders placed in this period)`,
      hours(median(rows.map((r) => r.steps[i]).filter((ms): ms is number => ms != null))),
    ]),
    [],
    ["Order", "Dealer", "Station", "Status", "PMS litres", "AGO litres", "Value KES", "Submitted (Nairobi)", ...STEPS.map((s) => `${s.label} (hours)`)],
    ...rows.map(({ o, steps }) => [
      o.reference,
      o.dealerName,
      o.stationName,
      statusLabel(o.status),
      String(litres(o, "PMS")),
      String(litres(o, "AGO")),
      o.amountDue ?? "",
      nairobiStamp(o.createdAt),
      ...steps.map(hours),
    ]),
  ];
  // UTF-8 marker and CRLF so Excel shows "→" and "–"; every cell is defused against formulas.
  return "\uFEFF" + lines.map((cells) => cells.map((cell) => csvEscape(sanitizeSpreadsheetText(cell))).join(",")).join("\r\n") + "\r\n";
}
