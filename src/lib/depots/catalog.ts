/**
 * Operational depots for Depot & Operations invites and scoping.
 * Codes match LOADING_WAREHOUSES keys; display names match staff analytics labels.
 */
import { prisma } from "@/lib/prisma";
import { LOADING_WAREHOUSES } from "@/lib/integrations/odoo/quotation-contract";

export const OPERATIONAL_DEPOTS = [
  { code: "KPC_NAKURU", name: "KPC Nakuru" },
  { code: "KPC_ELDORET", name: "KPC Eldoret" },
  { code: "KPC_KISUMU", name: "KPC Kisumu" },
  { code: "LAKE_OIL_NRB", name: "Lake Oil Nairobi" },
] as const;

export type OperationalDepotCode = (typeof OPERATIONAL_DEPOTS)[number]["code"];

const CODE_SET = new Set<string>(OPERATIONAL_DEPOTS.map((d) => d.code));

export function isOperationalDepotCode(code: string): code is OperationalDepotCode {
  return CODE_SET.has(code);
}

/** Ensure the four loading terminals exist as Depot rows (idempotent). */
export async function ensureOperationalDepots() {
  for (const depot of OPERATIONAL_DEPOTS) {
    // Codes align with LOADING_WAREHOUSES keys used for order fulfillment.
    void LOADING_WAREHOUSES[depot.code];
    await prisma.depot.upsert({
      where: { code: depot.code },
      create: { code: depot.code, name: depot.name },
      update: { name: depot.name },
    });
  }
}

/** Depots available on the invite form — operational terminals only. */
export async function listInviteDepots() {
  await ensureOperationalDepots();
  return prisma.depot.findMany({
    where: { code: { in: [...CODE_SET] } },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
}
