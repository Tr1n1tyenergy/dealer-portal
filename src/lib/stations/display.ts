/**
 * Label for a station in UI: the portal station name (Rimpa, Thome, …).
 * Prefer `name` over `tradingName` — tradingName is often the Odoo customer /
 * dealer trading alias and would duplicate the dealership in "Dealer & Station" panels.
 */
export function stationDisplayName(
  station: { name?: string | null; tradingName?: string | null } | null | undefined
): string {
  return stationDisplayNameOrNull(station) ?? "—";
}

/** Same as {@link stationDisplayName}, but `null` when nothing usable is set. */
export function stationDisplayNameOrNull(
  station: { name?: string | null; tradingName?: string | null } | null | undefined
): string | null {
  const name = station?.name?.trim();
  if (name) return name;
  const trading = station?.tradingName?.trim();
  if (trading) return trading;
  return null;
}
