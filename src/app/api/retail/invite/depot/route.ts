import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi, jsonError } from "@/lib/api-auth";
import {
  EmailDeliveryError,
  emailDeliveryConfigured,
  invitationEmailHtml,
  sendEmail,
} from "@/lib/email";
import { logActivity } from "@/lib/activity";
import { mayExposeSensitiveAuthUrls } from "@/lib/security/expose-sensitive-urls";
import { ensureOperationalDepots } from "@/lib/depots/catalog";
import { createDepotInvite } from "@/lib/depots/depot-invite";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";

const schema = z.object({
  depotId: z.string().min(1).max(64),
  email: z.string().max(254).email(),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
});

export async function POST(req: Request) {
  const auth = await requirePermissionApi("retailUsers", "act");
  if ("error" in auth) return auth.error;

  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  await ensureOperationalDepots();

  if (!emailDeliveryConfigured()) {
    return jsonError(
      "Email delivery is not configured. Set RESEND_API_KEY before inviting depot managers.",
      503
    );
  }

  const created = await createDepotInvite(parsed.data);
  if (!created.ok) return jsonError(created.message, created.status);
  const { user, token, depot } = created;

  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const activateUrl = `${baseUrl}/depot/activate?token=${token}`;

  try {
    await sendEmail({
      to: user.email,
      subject: "Activate your Trinity Depot & Operations account",
      html: invitationEmailHtml({
        firstName: user.firstName,
        activateUrl,
        roleLabel: "Depot Manager",
        detail: `You have been invited to manage ${depot.name} on the Depot & Operations portal.`,
      }),
    });
  } catch (err) {
    await prisma.invitationToken.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    const message =
      err instanceof EmailDeliveryError ? err.message : "Invitation email could not be sent.";
    return jsonError(message, 503);
  }

  await logActivity({
    actorId: auth.session.user.id,
    action: "DEPOT_MANAGER_INVITED",
    entity: "User",
    entityId: user.id,
    meta: { email: user.email, depotId: depot.id, depotCode: depot.code, depotName: depot.name },
  });

  const payload: Record<string, unknown> = {
    user: { ...user, depotId: depot.id, depotName: depot.name },
    invitationSent: true,
  };
  if (mayExposeSensitiveAuthUrls()) {
    payload.activateUrl = activateUrl;
  }

  return NextResponse.json(payload, { status: 201 });
}
