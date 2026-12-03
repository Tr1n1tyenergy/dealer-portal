import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/tokens";
import { jsonError } from "@/lib/api-auth";
import { logActivity } from "@/lib/activity";
import { validatePasswordStrength } from "@/lib/security/password-policy";
import { clearLoginFailures } from "@/lib/security/auth-throttle";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";
import { loginPathFor } from "@/lib/security/login-path";
import { invalidateUserSessionCache } from "@/lib/auth";
import { syncPasswordForEmail } from "@/lib/users/access-accounts";

const schema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  const strength = validatePasswordStrength(parsed.data.password);
  if (!strength.ok) return jsonError(strength.message, 400);

  const reset = await prisma.passwordResetToken.findUnique({
    where: { token: hashToken(parsed.data.token) },
    include: { user: { select: { status: true, email: true, accountType: true } } },
  });

  // A disabled account stays disabled: the reset below would otherwise switch it back to ACTIVE.
  if (!reset || reset.usedAt || reset.expiresAt < new Date() || reset.user.status === "DISABLED") {
    return jsonError("Reset link is invalid or expired.", 400);
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const passwordChangedAt = new Date();

  const { user, siblings } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: reset.userId },
      data: { passwordHash, status: "ACTIVE", passwordChangedAt },
      select: { email: true, accountType: true },
    });
    await tx.passwordResetToken.update({
      where: { id: reset.id },
      data: { usedAt: new Date() },
    });
    const siblings = await syncPasswordForEmail(tx, user.email, passwordHash, passwordChangedAt);
    return { user, siblings };
  });

  // Other devices signed in before the reset are signed out: at once on this server, within 5 s on the others.
  for (const sibling of siblings) {
    invalidateUserSessionCache(sibling.id);
  }

  // The lock message tells people to reset their password, so a reset has to lift it.
  await clearLoginFailures(user.email);

  await logActivity({
    actorId: reset.userId,
    action: "PASSWORD_RESET_COMPLETED",
    entity: "User",
    entityId: reset.userId,
  });

  // Each portal only accepts its own accounts, so send the user back to theirs.
  return NextResponse.json({ ok: true, loginPath: loginPathFor(user.accountType) });
}
