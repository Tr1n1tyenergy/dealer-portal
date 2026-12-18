import { centsToAmount, toCents } from "@/lib/orders/payments";

export { centsToAmount, toCents };

export function amountToCentsSafe(amount: string | number | null | undefined): number {
  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) return 0;
    return Math.round(amount * 100);
  }
  return toCents(amount) ?? 0;
}
