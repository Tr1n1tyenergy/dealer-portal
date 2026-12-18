import type { PrismaClient } from "@prisma/client";
import type { ResolvedRecipient } from "./types";

type Db = PrismaClient | Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/**
 * Every ACTIVE INTERNAL user + ACTIVE DEALER users on the order's organisation.
 * Deduped by lowercased email. Invalid/missing emails returned as warnings.
 */
export async function resolveOrderNotifyRecipients(
  db: Db,
  orderId: string
): Promise<{ recipients: ResolvedRecipient[]; warnings: string[] }> {
  const order = await db.dealerOrder.findUnique({
    where: { id: orderId },
    select: { dealerOrganizationId: true },
  });
  if (!order) return { recipients: [], warnings: [`Order ${orderId} not found for recipient resolution.`] };

  const [internals, dealers] = await Promise.all([
    db.user.findMany({
      where: { accountType: "INTERNAL", status: "ACTIVE" },
      select: { email: true, id: true },
    }),
    db.user.findMany({
      where: {
        accountType: "DEALER",
        status: "ACTIVE",
        dealerOrganizationId: order.dealerOrganizationId,
      },
      select: { email: true, id: true },
    }),
  ]);

  const warnings: string[] = [];
  const seen = new Set<string>();
  const recipients: ResolvedRecipient[] = [];

  const push = (email: string | null | undefined, kind: ResolvedRecipient["kind"], userId: string) => {
    const raw = (email ?? "").trim();
    if (!raw) {
      warnings.push(`${kind} user ${userId} has no email address.`);
      return;
    }
    if (!isValidEmail(raw)) {
      warnings.push(`${kind} user ${userId} has invalid email "${raw}".`);
      return;
    }
    const key = raw.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    recipients.push({ email: raw, kind });
  };

  for (const u of internals) push(u.email, "INTERNAL", u.id);
  for (const u of dealers) push(u.email, "DEALER", u.id);

  return { recipients, warnings };
}

/** Same recipient policy as an order: every active internal user plus the dealer's active users. */
export async function resolveDealerNotifyRecipients(
  db: Db,
  dealerOrganizationId: string
): Promise<{ recipients: ResolvedRecipient[]; warnings: string[] }> {
  const [internals, dealers] = await Promise.all([
    db.user.findMany({
      where: { accountType: "INTERNAL", status: "ACTIVE" },
      select: { email: true, id: true },
    }),
    db.user.findMany({
      where: { accountType: "DEALER", status: "ACTIVE", dealerOrganizationId },
      select: { email: true, id: true },
    }),
  ]);

  const warnings: string[] = [];
  const seen = new Set<string>();
  const recipients: ResolvedRecipient[] = [];
  const push = (email: string | null | undefined, kind: ResolvedRecipient["kind"], userId: string) => {
    const raw = (email ?? "").trim();
    if (!raw) {
      warnings.push(`${kind} user ${userId} has no email address.`);
      return;
    }
    if (!isValidEmail(raw)) {
      warnings.push(`${kind} user ${userId} has invalid email "${raw}".`);
      return;
    }
    const key = raw.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    recipients.push({ email: raw, kind });
  };
  for (const u of internals) push(u.email, "INTERNAL", u.id);
  for (const u of dealers) push(u.email, "DEALER", u.id);
  return { recipients, warnings };
}
