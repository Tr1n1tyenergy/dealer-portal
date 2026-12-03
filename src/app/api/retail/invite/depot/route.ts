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
import { createDepotInvite, lookupDepotManagerByEmail } from "@/lib/depots/depot-invite";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";

const schema = z
  .object({
    depotIds: z.array(z.string().min(1).max(64)).min(1).max(20).optional(),
    depotId: z.string().min(1).max(64).optional(),
    email: z.string().max(254).email(),
    firstName: z.string().max(100).optional(),
    lastName: z.string().max(100).optional(),
  })
  .refine((body) => (body.depotIds?.length ?? 0) > 0 || Boolean(body.depotId), {
    message: "Select at least one depot.",
  });

/** Lookup an existing depot manager by email for the add-depot invite UX. */
export async function GET(req: Request) {
  const auth = await requirePermissionApi("retailUsers", "view");
  if ("error" in auth) return auth.error;

  const email = new URL(req.url).searchParams.get("email")?.trim() ?? "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ manager: null });
  }

  await ensureOperationalDepots();
  const manager = await lookupDepotManagerByEmail(email);
  return NextResponse.json({ manager });
}

export async function POST(req: Request) {
  const auth = await requirePermissionApi("retailUsers", "act");
  if ("error" in auth) return auth.error;

  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  await ensureOperationalDepots();

  const depotIds = parsed.data.depotIds?.length
    ? parsed.data.depotIds
    : parsed.data.depotId
      ? [parsed.data.depotId]
      : [];

  const created = await createDepotInvite({
    depotIds,
    email: parsed.data.email,
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
  });
  if (!created.ok) return jsonError(created.message, created.status);
  const { user, token, depots, addedOnly } = created;

  const depotNames = depots.map((d) => d.name).join(", ");
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  let activateUrl: string | null = null;

  if (token) {
    if (!emailDeliveryConfigured()) {
      return jsonError(
        "Email delivery is not configured. Set RESEND_API_KEY before inviting depot managers.",
        503
      );
    }
    activateUrl = `${baseUrl}/depot/activate?token=${token}`;
    try {
      await sendEmail({
        to: user.email,
        subject: "Activate your Trinity Depot & Operations account",
        html: invitationEmailHtml({
          firstName: user.firstName,
          activateUrl,
          roleLabel: "Depot Manager",
          detail: `You have been invited to manage ${depotNames} on the Depot & Operations portal.`,
        }),
      });
    } catch (err) {
      if (!addedOnly) {
        await prisma.invitationToken.deleteMany({ where: { userId: user.id } });
        await prisma.depotMembership.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      }
      const message =
        err instanceof EmailDeliveryError ? err.message : "Invitation email could not be sent.";
      return jsonError(message, 503);
    }
  } else if (!addedOnly) {
    return jsonError("Could not create an activation link for this invite.", 500);
  } else if (emailDeliveryConfigured()) {
    try {
      await sendEmail({
        to: user.email,
        subject: "Additional depot access on Trinity Depot & Operations",
        html: invitationEmailHtml({
          firstName: user.firstName,
          activateUrl: `${baseUrl}/depot/login`,
          roleLabel: "Depot Manager",
          detail: `You can now manage ${depotNames}. Sign in and use the depot switcher to change views.`,
        }),
      });
    } catch {
      /* membership already saved; email is best-effort for add-on depots */
    }
  }

  await logActivity({
    actorId: auth.session.user.id,
    action: addedOnly ? "DEPOT_MANAGER_DEPOTS_ADDED" : "DEPOT_MANAGER_INVITED",
    entity: "User",
    entityId: user.id,
    meta: {
      email: user.email,
      depotIds: depots.map((d) => d.id),
      depotCodes: depots.map((d) => d.code),
      depotNames: depots.map((d) => d.name),
      addedOnly,
    },
  });

  const payload: Record<string, unknown> = {
    user: {
      ...user,
      depotIds: depots.map((d) => d.id),
      depotNames: depots.map((d) => d.name),
    },
    invitationSent: Boolean(token),
    addedOnly,
  };
  if (activateUrl && mayExposeSensitiveAuthUrls()) {
    payload.activateUrl = activateUrl;
  }

  return NextResponse.json(payload, { status: addedOnly ? 200 : 201 });
}
