import { jsonError, requirePermissionApi } from "@/lib/api-auth";
import { analyticsCsv, EXPORT_RANGES, exportWindowStart, type ExportRange } from "@/lib/insights/export";
import { loadOrdersPlaced } from "@/lib/insights/load";

export const runtime = "nodejs";

/** Staff Analytics as CSV: ?range=day|week|month|year (Nairobi time). Needs Analytics view. */
export async function GET(req: Request) {
  const auth = await requirePermissionApi("analytics", "view");
  if ("error" in auth) return auth.error;
  const range = new URL(req.url).searchParams.get("range") ?? "month";
  if (!(range in EXPORT_RANGES)) return jsonError("Choose day, week, month or year.", 400);

  const now = new Date();
  const start = exportWindowStart(range as ExportRange, now);
  const { orders, history } = await loadOrdersPlaced(start, now);
  const csv = analyticsCsv(orders, history, start, now, EXPORT_RANGES[range as ExportRange]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="analytics-${range}-${now.toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
