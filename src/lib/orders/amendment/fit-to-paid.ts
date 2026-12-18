import { toCents } from "@/lib/orders/payments";
import { amendedPfiTotals, type AmendLineInput, type FrozenLine } from "@/lib/orders/amendment/pricing";

export type FitToPaidResult = {
  lines: AmendLineInput[];
  pms: number;
  ago: number;
  total: string;
  totalCents: number;
  /** Cents of receipted funds not consumed by the fitted (or proposed) order value. */
  surplusCents: number;
};

function totalsCents(currentLines: FrozenLine[], revised: AmendLineInput[]): number | null {
  try {
    const t = amendedPfiTotals({ currentLines, revised });
    return toCents(t.total);
  } catch {
    return null;
  }
}

/**
 * Scale current PMS/AGO quantities proportionally so revised PFI total is as close as
 * possible to `targetTotalCents` without exceeding it (whole litres only).
 */
export function fitQuantitiesToReceiptedFunds(input: {
  currentLines: FrozenLine[];
  /** Verified receipted funds (R) in cents. */
  targetTotalCents: number;
}): FitToPaidResult | null {
  const target = Math.max(0, Math.floor(input.targetTotalCents));
  if (target <= 0) return null;

  const pmsLine = input.currentLines.find((l) => l.product === "PMS");
  const agoLine = input.currentLines.find((l) => l.product === "AGO");
  const basePms = Math.max(0, Math.floor(pmsLine?.quantityLitres ?? 0));
  const baseAgo = Math.max(0, Math.floor(agoLine?.quantityLitres ?? 0));
  if (basePms + baseAgo <= 0) return null;

  const baseTotal = totalsCents(input.currentLines, [
    { product: "PMS", quantityLitres: basePms },
    { product: "AGO", quantityLitres: baseAgo },
  ]);
  if (baseTotal == null || baseTotal <= 0) return null;

  // Already at or under receipted — keep current quantities.
  if (baseTotal <= target) {
    return {
      lines: [
        { product: "PMS", quantityLitres: basePms },
        { product: "AGO", quantityLitres: baseAgo },
      ],
      pms: basePms,
      ago: baseAgo,
      total: (baseTotal / 100).toFixed(2),
      totalCents: baseTotal,
      surplusCents: target - baseTotal,
    };
  }

  let lo = 0;
  let hi = 1_000_000; // scale in millionths
  let best: { pms: number; ago: number; cents: number } | null = null;

  for (let i = 0; i < 40; i++) {
    const mid = Math.floor((lo + hi) / 2);
    const factor = mid / 1_000_000;
    const pms = Math.max(0, Math.floor(basePms * factor));
    const ago = Math.max(0, Math.floor(baseAgo * factor));
    if (pms + ago <= 0) {
      lo = mid + 1;
      continue;
    }
    const cents = totalsCents(input.currentLines, [
      { product: "PMS", quantityLitres: pms },
      { product: "AGO", quantityLitres: ago },
    ]);
    if (cents == null) {
      hi = mid - 1;
      continue;
    }
    if (cents <= target) {
      best = { pms, ago, cents };
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (!best) {
    // Minimal one-litre of whichever product has a price.
    const tryPms = pmsLine?.unitPriceExVat ? 1 : 0;
    const tryAgo = !tryPms && agoLine?.unitPriceExVat ? 1 : tryPms ? 0 : agoLine?.unitPriceExVat ? 1 : 0;
    const cents = totalsCents(input.currentLines, [
      { product: "PMS", quantityLitres: tryPms },
      { product: "AGO", quantityLitres: tryAgo },
    ]);
    if (cents == null || cents > target) return null;
    best = { pms: tryPms, ago: tryAgo, cents };
  }

  return {
    lines: [
      { product: "PMS", quantityLitres: best.pms },
      { product: "AGO", quantityLitres: best.ago },
    ],
    pms: best.pms,
    ago: best.ago,
    total: (best.cents / 100).toFixed(2),
    totalCents: best.cents,
    surplusCents: Math.max(0, target - best.cents),
  };
}

/** True when revised PFI exceeds verified receipted funds. */
export function revisedExceedsReceipted(revisedTotal: string | null | undefined, receiptedCents: number): boolean {
  if (receiptedCents <= 0) return false;
  const v = toCents(revisedTotal);
  if (v == null) return false;
  return v > receiptedCents;
}
