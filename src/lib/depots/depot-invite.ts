/**
 * Create a pending Depot Manager account bound to one operational depot,
 * with a hashed invitation token for /depot/activate.
 */
import { prisma } from "@/lib/prisma";
import { daysFromNow, generateSecureToken, hashToken } from "@/lib/tokens";
import { isOperationalDepotCode } from "@/lib/depots/catalog";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export type DepotInviteConflict = { status: 409 | 400; message: string };

export async function createDepotInvite(input: {
  depotId: string;
  email: string;
  firstName: string;
  lastName: string;
}): Promise<
  | {
      ok: true;
      user: { id: string; email: string; firstName: string; lastName: string; status: string };
      token: string;
      depot: { id: string; code: string; name: string };
    }
  | ({ ok: false } & DepotInviteConflict)
> {
  const email = normalizeEmail(input.email);
  const depot = await prisma.depot.findUnique({
    where: { id: input.depotId },
    select: { id: true, code: true, name: true },
  });
  if (!depot || !isOperationalDepotCode(depot.code)) {
    return { ok: false, status: 400, message: "Select a valid depot." };
  }

  if (await prisma.user.findUnique({ where: { email } })) {
    return { ok: false, status: 409, message: "A user with this email already exists." };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email } })) {
        return { ok: false as const, status: 409 as const, message: "A user with this email already exists." };
      }

      const user = await tx.user.create({
        data: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email,
          department: "Depot",
          role: "DEPOT_MANAGER",
          accountType: "DEPOT",
          status: "PENDING",
          depotId: depot.id,
          permissions: "[]",
        },
        select: { id: true, email: true, firstName: true, lastName: true, status: true },
      });

      const token = generateSecureToken();
      await tx.invitationToken.create({
        data: { token: hashToken(token), userId: user.id, expiresAt: daysFromNow(7) },
      });

      return { ok: true as const, user, token, depot };
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return { ok: false, status: 409, message: "A user with this email already exists." };
    }
    throw error;
  }
}
