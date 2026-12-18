import { formatKes } from "@/lib/orders/money";
import { centsToAmount } from "@/lib/orders/payments";

/** Monetary cell: never treat unknown/unmapped as a verified zero. */
export function creditMoneyLabel(
  cents: number,
  status: string
): { text: string; known: boolean } {
  if (status === "UNMAPPED" || status === "UNAVAILABLE") {
    return { text: "—", known: false };
  }
  return { text: formatKes(centsToAmount(cents)), known: true };
}

/** Prefer a short human-readable Odoo customer ref; keep raw external id for tooltips. */
export function odooCustomerDisplay(
  code: string,
  partnerId: number | null
): { short: string; full: string | null } {
  const raw = (code || "").trim();
  if (!raw || raw === "—") {
    return { short: partnerId != null ? `#${partnerId}` : "—", full: null };
  }
  if (raw.startsWith("__export__.")) {
    return {
      short: partnerId != null ? `#${partnerId}` : "Mapped",
      full: raw,
    };
  }
  return { short: raw, full: raw === String(partnerId) ? null : raw };
}

export function statusPillClass(status: string) {
  if (status === "VERIFIED") return "is-verified";
  if (status === "STALE") return "is-stale";
  if (status === "UNMAPPED") return "is-unmapped";
  return "is-unavailable";
}

export function statusPillLabel(status: string) {
  if (status === "VERIFIED") return "Verified";
  if (status === "STALE") return "Stale";
  if (status === "UNMAPPED") return "Unmapped";
  return "Unavailable";
}

export function formatSyncStamp(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
