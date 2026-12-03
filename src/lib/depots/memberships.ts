import { prisma } from "@/lib/prisma";

/** Depot ids this depot-manager user may operate (memberships, else legacy User.depotId). */
export async function userDepotIds(userId: string): Promise<string[]> {
  const rows = await prisma.depotMembership.findMany({
    where: { userId },
    select: { depotId: true },
    orderBy: { createdAt: "asc" },
  });
  if (rows.length) return rows.map((row) => row.depotId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { depotId: true, accountType: true },
  });
  if (user?.accountType === "DEPOT" && user.depotId) return [user.depotId];
  return [];
}

export async function listUserDepots(userId: string) {
  const ids = await userDepotIds(userId);
  if (!ids.length) return [];
  return prisma.depot.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });
}

/**
 * A PENDING/ACTIVE depot manager already bound to this depot (membership or legacy depotId),
 * other than `exceptUserId` when adding more depots to the same person.
 */
export async function findLiveDepotManager(
  depotId: string,
  exceptUserId?: string
): Promise<{ email: string } | null> {
  const viaMembership = await prisma.depotMembership.findFirst({
    where: {
      depotId,
      ...(exceptUserId ? { userId: { not: exceptUserId } } : {}),
      user: {
        accountType: "DEPOT",
        status: { in: ["PENDING", "ACTIVE"] },
      },
    },
    select: { user: { select: { email: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (viaMembership) return { email: viaMembership.user.email };

  const legacy = await prisma.user.findFirst({
    where: {
      accountType: "DEPOT",
      depotId,
      status: { in: ["PENDING", "ACTIVE"] },
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
    },
    select: { email: true },
    orderBy: { createdAt: "asc" },
  });
  return legacy;
}
