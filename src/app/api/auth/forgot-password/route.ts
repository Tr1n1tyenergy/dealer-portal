import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/api-auth";
import { generateSecureToken, hoursFromNow, hashToken } from "@/lib/tokens";
import {
  EmailDeliveryError,
  emailDeliveryConfigured,
  passwordResetEmailHtml,
  sendEmail,
} from "@/lib/email";
import { logActivity } from "@/lib/activity";
import { allowPasswordReset } from "@/lib/security/auth-throttle";
import { clientIp } from "@/lib/security/client-ip";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";
import { portalToAccountType } from "@/lib/users/access-accounts";

const schema = z.object({
  email: z.string().max(254).email(),
  /** Which portal access grant to reset when the email has more than one. */
  portal: z.enum(["staff", "dealer", "depot"]).optional(),
});

/** Generic success — never reveals whether the account exists or returns reset URLs. */
const GENERIC_OK = { ok: true as const };

export async function POST(req: Request) {
  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  const email = parsed.data.email.toLowerCase().trim();
  const accountType = portalToAccountType(parsed.data.portal);

  // Over the limit: same answer as success, but no email (protects inboxes and the Resend quota).
  if (!(await allowPasswordReset(email, clientIp(req.headers)))) {
    return NextResponse.json(GENERIC_OK);
  }
  const user = await prisma.user.findFirst({
    where: { email, accountType },
  });

  // Always succeed to avoid account enumeration
  if (!user || user.status === "DISABLED") {
    return NextResponse.json(GENERIC_OK);
  }

  // Without a mail provider we refuse to mint tokens (no alternate disclosure channel).
  if (!emailDeliveryConfigured()) {
    console.error("[forgot-password] RESEND_API_KEY is not configured; reset not sent.");
    return NextResponse.json(GENERIC_OK);
  }

  const token = generateSecureToken();
  await prisma.passwordResetToken.create({
    data: {
      token: hashToken(token),
      userId: user.id,
      expiresAt: hoursFromNow(1),
    },
  });

  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const resetUrl = `${baseUrl}/intelligence/reset-password?token=${token}`;

  try {
    await sendEmail({
      to: user.email,
      subject: "Reset your Trinity Retail Intelligence password",
      html: passwordResetEmailHtml({ firstName: user.firstName, resetUrl }),
    });
  } catch (err) {
    // Do not leak tokens. Invalidate unused token on delivery failure.
    await prisma.passwordResetToken
      .update({
        where: { token: hashToken(token) },
        data: { usedAt: new Date() },
      })
      .catch(() => undefined);

    if (err instanceof EmailDeliveryError) {
      console.error("[forgot-password] email delivery failed");
      return NextResponse.json(GENERIC_OK);
    }
    console.error("[forgot-password] unexpected email failure");
    return NextResponse.json(GENERIC_OK);
  }

  await logActivity({
    actorId: user.id,
    action: "PASSWORD_RESET_REQUESTED",
    entity: "User",
    entityId: user.id,
  });

  return NextResponse.json(GENERIC_OK);
}
