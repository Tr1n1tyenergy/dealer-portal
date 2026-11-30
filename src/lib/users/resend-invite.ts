import { prisma } from "@/lib/prisma";
import { daysFromNow, generateSecureToken, hashToken } from "@/lib/tokens";
import { EmailDeliveryError, invitationEmailHtml, sendEmail } from "@/lib/email";
import { invalidateUserSessionCache } from "@/lib/security/session-cache";

const PORTAL = {
  INTERNAL: { path: "/intelligence/activate", subject: "Welcome to Trinity Retail Intelligence" },
  DEALER: { path: "/dealer/activate", subject: "Activate your Trinity Dealer Portal account" },
  DEPOT: { path: "/depot/activate", subject: "Activate your Trinity Depot & Operations account" },
} as const;

type Target = {
  id: string;
  email: string;
  firstName: string;
  accountType: string;
  depotId?: string | null;
};

/**
 * Email a fresh activation link for the person's own portal. The account is reset (password
 * cleared, PENDING, older links removed) only after the email went out, so a failed send changes nothing.
 */
export async function resendInvite(
  user: Target,
): Promise<{ ok: true; activateUrl: string } | { ok: false; status: 400 | 503; message: string }> {
  const portal = PORTAL[user.accountType as keyof typeof PORTAL];
  if (!portal) {
    return { ok: false, status: 400, message: "This account type cannot receive invitation emails." };
  }

  let roleLabel: string | undefined;
  let detail: string | undefined;
  if (user.accountType === "DEPOT") {
    roleLabel = "Depot Manager";
    const depot =
      user.depotId != null
        ? await prisma.depot.findUnique({
            where: { id: user.depotId },
            select: { name: true },
          })
        : null;
    detail = depot?.name
      ? `You have been invited to manage ${depot.name} on the Depot & Operations portal.`
      : "You have been invited to the Depot & Operations portal.";
  }

  const token = generateSecureToken();
  await prisma.invitationToken.create({ data: { token: hashToken(token), userId: user.id, expiresAt: daysFromNow(7) } });
  const activateUrl = `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}${portal.path}?token=${token}`;

  try {
    await sendEmail({
      to: user.email,
      subject: portal.subject,
      html: invitationEmailHtml({ firstName: user.firstName, activateUrl, roleLabel, detail }),
    });
  } catch (err) {
    await prisma.invitationToken.deleteMany({ where: { token: hashToken(token) } });
    return { ok: false, status: 503, message: err instanceof EmailDeliveryError ? err.message : "Invitation email could not be sent." };
  }

  await prisma.$transaction([
    prisma.invitationToken.deleteMany({ where: { userId: user.id, token: { not: hashToken(token) } } }),
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: null, status: "PENDING" } }),
  ]);
  invalidateUserSessionCache(user.id);
  return { ok: true, activateUrl };
}
