import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/tokens";
import { jsonError } from "@/lib/api-auth";
import { logActivity } from "@/lib/activity";
import { validatePasswordStrength } from "@/lib/security/password-policy";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";
import { invalidateUserSessionCache } from "@/lib/auth";
import { syncPasswordForEmail } from "@/lib/users/access-accounts";

const schema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(1).max(200),
});

/** Lookup invite email for activate UI (read-only; no secrets). */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token || token.length < 10) return jsonError("Invalid token", 400);

  const invite = await prisma.invitationToken.findUnique({
    where: { token: hashToken(token) },
    include: { user: { select: { email: true, accountType: true, firstName: true, status: true } } },
  });

  if (!invite || invite.usedAt || invite.expiresAt < new Date() || invite.user.status === "DISABLED") {
    return jsonError(
      "Invitation is invalid or expired. If you received more than one invite, open the newest email or ask staff to resend.",
      400
    );
  }

  return NextResponse.json({
    email: invite.user.email,
    accountType: invite.user.accountType,
    firstName: invite.user.firstName,
  });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  const strength = validatePasswordStrength(parsed.data.password);
  if (!strength.ok) return jsonError(strength.message, 400);

  const invite = await prisma.invitationToken.findUnique({
    where: { token: hashToken(parsed.data.token) },
    include: { user: true },
  });

  // A disabled account stays disabled, even with an invite issued before it was disabled.
  if (!invite || invite.usedAt || invite.expiresAt < new Date() || invite.user.status === "DISABLED") {
    return jsonError(
      "Invitation is invalid or expired. If you received more than one invite, open the newest email or ask staff to resend.",
      400
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const passwordChangedAt = new Date();
  const usedAt = new Date();

  const siblings = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: invite.userId },
      data: {
        passwordHash,
        status: "ACTIVE",
        passwordChangedAt,
      },
    });
    await tx.invitationToken.update({
      where: { id: invite.id },
      data: { usedAt },
    });
    // Any other unused invites for this person (e.g. from a double-send) cannot be reused.
    await tx.invitationToken.updateMany({
      where: { userId: invite.userId, usedAt: null, id: { not: invite.id } },
      data: { usedAt },
    });
    // One email / one password across dealer + depot + staff grants.
    return syncPasswordForEmail(tx, invite.user.email, passwordHash, passwordChangedAt);
  });

  for (const sibling of siblings) {
    invalidateUserSessionCache(sibling.id);
  }

  await logActivity({
    actorId: invite.userId,
    action: "ACCOUNT_ACTIVATED",
    entity: "User",
    entityId: invite.userId,
  });

  return NextResponse.json({ ok: true });
}
