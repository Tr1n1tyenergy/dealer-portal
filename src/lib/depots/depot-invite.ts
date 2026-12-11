/**
 * Create or extend a Depot Manager account for one or more operational depots,
 * with a hashed invitation token for /depot/activate when the account is new/pending.
 *
 * Rules:
 * - One live manager per depot (like one dealer login per company), except the same email
 *   may be granted additional depots.
 * - One DEPOT User row per email; extra depots are DepotMembership rows.
 */
import { prisma } from "@/lib/prisma";
import { daysFromNow, generateSecureToken, hashToken } from "@/lib/tokens";
import { isOperationalDepotCode, listInviteDepots } from "@/lib/depots/catalog";
import { findLiveDepotManager } from "@/lib/depots/memberships";
import {
  findAccessConflict,
  normalizeAccessEmail,
  sameAccessConflictMessage,
} from "@/lib/users/access-accounts";

export type DepotInviteConflict = { status: 409 | 400; message: string };

export type DepotManagerLookup = {
  user: { id: string; email: string; firstName: string; lastName: string; status: string };
  managedDepots: { id: string; code: string; name: string }[];
  /** Operational depots this person can still be granted (free, not already theirs). */
  addableDepots: { id: string; code: string; name: string }[];
};

/** Used by the invite form when staff type an email that already holds depot access. */
export async function lookupDepotManagerByEmail(emailRaw: string): Promise<DepotManagerLookup | null> {
  const email = normalizeAccessEmail(emailRaw);
  if (!email || !email.includes("@")) return null;

  const user = await prisma.user.findFirst({
    where: { email, accountType: "DEPOT", status: { in: ["PENDING", "ACTIVE"] } },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      status: true,
      depotId: true,
      depot: { select: { id: true, code: true, name: true } },
      depotMemberships: {
        select: { depot: { select: { id: true, code: true, name: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user) return null;

  const managedMap = new Map<string, { id: string; code: string; name: string }>();
  for (const row of user.depotMemberships) managedMap.set(row.depot.id, row.depot);
  if (user.depot) managedMap.set(user.depot.id, user.depot);
  const managedDepots = [...managedMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  const all = await listInviteDepots();
  const addableDepots: { id: string; code: string; name: string }[] = [];
  for (const depot of all) {
    if (managedMap.has(depot.id)) continue;
    const taken = await findLiveDepotManager(depot.id, user.id);
    if (taken) continue;
    addableDepots.push(depot);
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
    },
    managedDepots,
    addableDepots,
  };
}

export async function createDepotInvite(input: {
  depotIds: string[];
  email: string;
  firstName?: string | null;
  lastName?: string | null;
}): Promise<
  | {
      ok: true;
      user: { id: string; email: string; firstName: string; lastName: string; status: string };
      token: string | null;
      depots: { id: string; code: string; name: string }[];
      addedOnly: boolean;
    }
  | ({ ok: false } & DepotInviteConflict)
> {
  const email = normalizeAccessEmail(input.email);
  const uniqueIds = [...new Set(input.depotIds.map((id) => id.trim()).filter(Boolean))];
  if (!uniqueIds.length) return { ok: false, status: 400, message: "Select at least one depot." };

  const depots = await prisma.depot.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, code: true, name: true },
  });
  if (depots.length !== uniqueIds.length) {
    return { ok: false, status: 400, message: "Select valid depots." };
  }
  for (const depot of depots) {
    if (!isOperationalDepotCode(depot.code)) {
      return { ok: false, status: 400, message: `Select a valid depot (${depot.name}).` };
    }
  }

  const existing = await prisma.user.findFirst({
    where: { email, accountType: "DEPOT" },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      status: true,
      depotId: true,
    },
  });

  if (existing?.status === "DISABLED") {
    return {
      ok: false,
      status: 409,
      message: sameAccessConflictMessage("DEPOT", { status: "DISABLED" }),
    };
  }

  const firstName = (input.firstName ?? "").trim() || existing?.firstName || "";
  const lastName = (input.lastName ?? "").trim() || existing?.lastName || "";
  if (!existing && (!firstName || !lastName)) {
    return { ok: false, status: 400, message: "First name and last name are required for a new depot manager." };
  }

  for (const depot of depots) {
    const taken = await findLiveDepotManager(depot.id, existing?.id);
    if (taken) {
      return {
        ok: false,
        status: 409,
        message: `${depot.name} already has a depot manager (${taken.email}). Ask an Admin to disable that account before inviting someone else.`,
      };
    }
  }

  if (!existing) {
    const conflict = await findAccessConflict(prisma, email, "DEPOT");
    if (conflict) return { ok: false, ...conflict };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      for (const depot of depots) {
        const taken = await findLiveDepotManager(depot.id, existing?.id);
        if (taken) {
          return {
            ok: false as const,
            status: 409 as const,
            message: `${depot.name} already has a depot manager (${taken.email}). Ask an Admin to disable that account before inviting someone else.`,
          };
        }
      }

      let user = existing;
      let token: string | null = null;
      let addedOnly = false;

      if (!user) {
        const again = await findAccessConflict(tx, email, "DEPOT");
        if (again) return { ok: false as const, ...again };

        user = await tx.user.create({
          data: {
            firstName,
            lastName,
            email,
            department: "Depot",
            role: "DEPOT_MANAGER",
            accountType: "DEPOT",
            status: "PENDING",
            depotId: depots[0].id,
            permissions: "[]",
          },
          select: { id: true, email: true, firstName: true, lastName: true, status: true, depotId: true },
        });

        token = generateSecureToken();
        await tx.invitationToken.create({
          data: { token: hashToken(token), userId: user.id, expiresAt: daysFromNow(7) },
        });
      } else {
        addedOnly = user.status === "ACTIVE";
        await tx.user.update({
          where: { id: user.id },
          data: {
            firstName: firstName || user.firstName,
            lastName: lastName || user.lastName,
            depotId: user.depotId ?? depots[0].id,
          },
        });
        if (user.status === "PENDING") {
          // Issue a fresh link for the new email, but do not delete prior unused invites.
          // Double-invite used to invalidate the first email and leave activate showing "—".
          token = generateSecureToken();
          await tx.invitationToken.create({
            data: { token: hashToken(token), userId: user.id, expiresAt: daysFromNow(7) },
          });
        }
      }

      for (const depot of depots) {
        await tx.depotMembership.upsert({
          where: { userId_depotId: { userId: user.id, depotId: depot.id } },
          create: { userId: user.id, depotId: depot.id },
          update: {},
        });
      }

      return {
        ok: true as const,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          status: user.status,
        },
        token,
        depots,
        addedOnly,
      };
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return {
        ok: false,
        status: 409,
        message: sameAccessConflictMessage("DEPOT", { status: "ACTIVE" }),
      };
    }
    throw error;
  }
}
