/**
 * Operational depots for Depot & Operations invites and scoping.
 * Codes match LOADING_WAREHOUSES keys; display names match staff analytics labels.
 */
import { prisma } from "@/lib/prisma";
import { LOADING_WAREHOUSES, type LoadingWarehouseKey } from "@/lib/integrations/odoo/quotation-contract";

export const OPERATIONAL_DEPOTS = [
  { code: "KPC_NAKURU", name: "KPC Nakuru" },
  { code: "KPC_ELDORET", name: "KPC Eldoret" },
  { code: "KPC_KISUMU", name: "KPC Kisumu" },
  { code: "LAKE_OIL_NRB", name: "Lake Oil Nairobi" },
] as const;

export type OperationalDepotCode = (typeof OPERATIONAL_DEPOTS)[number]["code"];

const CODE_SET = new Set<string>(OPERATIONAL_DEPOTS.map((d) => d.code));

/** Legacy Depot.code values from Odoo warehouse short codes (pre-unification). */
const LEGACY_ODOO_CODE_TO_KEY: Record<string, OperationalDepotCode> = {
  KPCNK: "KPC_NAKURU",
  KPCED: "KPC_ELDORET",
  KPCKS: "KPC_KISUMU",
  LakeO: "LAKE_OIL_NRB",
};

export function isOperationalDepotCode(code: string): code is OperationalDepotCode {
  return CODE_SET.has(code);
}

export function warehouseKeyForDepotCode(code: string): LoadingWarehouseKey | null {
  if (isOperationalDepotCode(code)) return code;
  return LEGACY_ODOO_CODE_TO_KEY[code] ?? null;
}

/**
 * Ensure the four loading terminals exist as Depot rows under warehouse keys,
 * and remapped any legacy short-code depots so orders/users point at the key rows.
 */
export async function ensureOperationalDepots() {
  for (const depot of OPERATIONAL_DEPOTS) {
    void LOADING_WAREHOUSES[depot.code];
    await prisma.depot.upsert({
      where: { code: depot.code },
      create: { code: depot.code, name: depot.name },
      update: { name: depot.name },
    });
  }

  // Remap users + orders from legacy short-code Depot rows onto key-code rows.
  for (const [legacy, key] of Object.entries(LEGACY_ODOO_CODE_TO_KEY)) {
    const [legacyDepot, keyDepot] = await Promise.all([
      prisma.depot.findUnique({ where: { code: legacy } }),
      prisma.depot.findUnique({ where: { code: key } }),
    ]);
    if (!legacyDepot || !keyDepot || legacyDepot.id === keyDepot.id) continue;
    await prisma.$transaction([
      prisma.dealerOrder.updateMany({
        where: { depotId: legacyDepot.id },
        data: { depotId: keyDepot.id },
      }),
      prisma.user.updateMany({
        where: { depotId: legacyDepot.id },
        data: { depotId: keyDepot.id },
      }),
    ]);
    // depotId on SupportTicket is added in the depot-portal migration; ignore if not migrated yet.
    try {
      await prisma.supportTicket.updateMany({
        where: { depotId: legacyDepot.id },
        data: { depotId: keyDepot.id },
      });
    } catch {
      /* column may not exist yet */
    }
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

/** Resolve the authenticated depot manager's Depot row (after ensure/remap). */
export async function resolveActorDepot(depotId: string | null | undefined) {
  await ensureOperationalDepots();
  if (!depotId) return null;
  return prisma.depot.findUnique({
    where: { id: depotId },
    select: { id: true, code: true, name: true },
  });
}
