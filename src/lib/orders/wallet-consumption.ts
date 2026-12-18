/** How much of a matched receipt still has to leave the prepayment wallet. */
export function walletConsumptionDue(matched: number, deposits: number, alreadyConsumed: number): number {
  const due = Math.round((Math.min(matched, deposits) - alreadyConsumed + Number.EPSILON) * 100) / 100;
  return due > 0.009 ? due : 0;
}
