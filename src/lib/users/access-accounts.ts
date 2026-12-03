/**
 * One email may hold at most one live access grant per portal family:
 * INTERNAL (staff), DEALER, and DEPOT. Cross-family access is allowed.
 */
import type { AccountType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

const ACCESS_LABEL: Record<AccountType, string> = {
  INTERNAL: "internal staff",
  DEALER: "dealer",
  DEPOT: "depot manager",
};

export function portalToAccountType(portal: string | null | undefined): AccountType {
  if (portal === "dealer" || portal === "DEALER") return "DEALER";
  if (portal === "depot" || portal === "DEPOT") return "DEPOT";
  return "INTERNAL";
}

export function normalizeAccessEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Conflict when this email already has the same access family. */
export function sameAccessConflictMessage(
  accountType: AccountType,
  existing: { status: string }
): string {
  const label = ACCESS_LABEL[accountType];
  if (existing.status === "PENDING") {
    return `A ${label} invitation is already pending for this email. Resend or revoke it from Pending Invitations.`;
  }
  if (existing.status === "DISABLED") {
    return `This email already has a disabled ${label} account. Re-enable or remove it before inviting again.`;
  }
  return `This email is already registered as a ${label} account.`;
}

export async function findAccessByEmail(
  db: Db,
  email: string,
  accountType: AccountType
) {
  // findFirst (not compound findUnique) so a stale Prisma client after schema
  // changes still resolves the portal-scoped row.
  return db.user.findFirst({
    where: {
      email: normalizeAccessEmail(email),
      accountType,
    },
  });
}

export async function findAccessConflict(
  db: Db,
  email: string,
  accountType: AccountType
): Promise<{ status: 409; message: string } | null> {
  const existing = await db.user.findFirst({
    where: {
      email: normalizeAccessEmail(email),
      accountType,
    },
    select: { status: true },
  });
  if (!existing) return null;
  return { status: 409, message: sameAccessConflictMessage(accountType, existing) };
}

/** Keep one password across every access grant that shares the email. */
export async function syncPasswordForEmail(
  db: Db,
  email: string,
  passwordHash: string,
  passwordChangedAt: Date = new Date()
) {
  const normalized = normalizeAccessEmail(email);
  await db.user.updateMany({
    where: { email: normalized },
    data: { passwordHash, passwordChangedAt },
  });
  return db.user.findMany({
    where: { email: normalized },
    select: { id: true },
  });
}
