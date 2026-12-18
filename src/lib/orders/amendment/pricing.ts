import { pfiTotals, PFI_VAT_RATE } from "@/lib/orders/pfi-totals";
import { OrderInputError } from "@/lib/orders/order-input";

export type AmendLineInput = { product: "PMS" | "AGO"; quantityLitres: number };

export type FrozenLine = {
  product: "PMS" | "AGO";
  quantityLitres: number;
  unitPriceExVat: string | null;
};

/**
 * Revised PFI totals using frozen unit prices only (Decision 2A).
 * Introducing a product with no frozen price is rejected.
 */
export function amendedPfiTotals(input: {
  currentLines: FrozenLine[];
  revised: AmendLineInput[];
}): ReturnType<typeof pfiTotals> {
  const priceByProduct = new Map<string, string>();
  for (const line of input.currentLines) {
    if (line.unitPriceExVat) priceByProduct.set(line.product, line.unitPriceExVat);
  }

  const priced: Array<{ product: "PMS" | "AGO"; quantityLitres: number; unitPriceExVat: string }> = [];
  for (const line of input.revised) {
    if (line.quantityLitres < 0 || !Number.isFinite(line.quantityLitres)) {
      throw new OrderInputError("Quantities must be valid non-negative numbers.");
    }
    if (line.quantityLitres === 0) continue;
    const price = priceByProduct.get(line.product);
    if (!price) {
      throw new OrderInputError(
        `No frozen unit price exists for ${line.product} on this order. Add ${line.product} only after pricing policy is confirmed.`
      );
    }
    priced.push({ product: line.product, quantityLitres: Math.floor(line.quantityLitres), unitPriceExVat: price });
  }
  if (priced.length === 0) {
    throw new OrderInputError("At least one product must have a positive quantity.");
  }
  return pfiTotals(priced, PFI_VAT_RATE);
}

export function linesChanged(current: FrozenLine[], revised: AmendLineInput[]): boolean {
  const cur = new Map(current.map((l) => [l.product, l.quantityLitres]));
  const rev = new Map(revised.map((l) => [l.product, Math.floor(l.quantityLitres)]));
  const products = new Set([...cur.keys(), ...rev.keys()]);
  for (const p of products) {
    if ((cur.get(p) ?? 0) !== (rev.get(p) ?? 0)) return true;
  }
  return false;
}
