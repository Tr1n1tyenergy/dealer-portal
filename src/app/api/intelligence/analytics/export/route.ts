import { logActivity } from "@/lib/activity";
import { jsonError, requirePermissionApi } from "@/lib/api-auth";
import { analyticsCsv, EXPORT_PERIODS, exportPeriod, type ExportPeriod } from "@/lib/insights/export";
import { loadOrdersPlaced } from "@/lib/insights/load";
import { nairobiBusinessDate } from "@/lib/stock-reporting/dates";
import { parseIsoDateParam, toIsoDateParam } from "@/lib/stock-reporting/staff-reconciliation";

export const runtime = "nodejs";

/** Staff Analytics as CSV: ?period=day|week|month|year&date=YYYY-MM-DD (Nairobi time). Needs Analytics view. */
export async function GET(req: Request) {
  const auth = await requirePermissionApi("analytics", "view");
  if ("error" in auth) return auth.error;
  const params = new URL(req.url).searchParams;
  const period = params.get("period") || "month";
  if (!Object.hasOwn(EXPORT_PERIODS, period)) return jsonError("Choose day, week, month or year.", 400);
  const rawDate = params.get("date");
  const date = rawDate ? parseIsoDateParam(rawDate) : null;
  if (rawDate && !date) return jsonError("Use a date like 2026-11-24.", 400);

  const now = new Date();
  const { start, end, label } = exportPeriod(period as ExportPeriod, date, now);
  if (start >= now) return jsonError("That period has not started yet.", 400);
  const day = toIsoDateParam(date ?? nairobiBusinessDate(now));
  const { orders, history } = await loadOrdersPlaced(start, end);
  const csv = analyticsCsv(orders, history, start, end, `${EXPORT_PERIODS[period as ExportPeriod]} · ${label}`);
  await logActivity({
    actorId: auth.session.user.id,
    action: "ANALYTICS_EXPORTED",
    entity: "Analytics",
    meta: { period, date: day, orders: orders.length },
  });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="analytics-${period}-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
