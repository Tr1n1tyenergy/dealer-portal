import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireDepotApi, jsonError } from "@/lib/api-auth";
import { userDepotIds } from "@/lib/depots/memberships";
import { invalidateUserSessionCache } from "@/lib/auth";
import { INVALID_JSON, readJson } from "@/lib/http/read-json";

const schema = z.object({
  depotId: z.string().min(1).max(64),
});

/** Switch the signed-in depot manager's active depot (User.depotId). */
export async function POST(req: Request) {
  const auth = await requireDepotApi();
  if ("error" in auth) return auth.error;

  const body = await readJson(req);
  if (body === undefined) return jsonError(INVALID_JSON, 400);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.flatten(), 400);

  const allowed = await userDepotIds(auth.session.user.id);
  if (!allowed.includes(parsed.data.depotId)) {
    return jsonError("You do not manage that depot.", 403);
  }

  const depot = await prisma.depot.findUnique({
    where: { id: parsed.data.depotId },
    select: { id: true, code: true, name: true },
  });
  if (!depot) return jsonError("Depot not found.", 404);

  await prisma.user.update({
    where: { id: auth.session.user.id },
    data: { depotId: depot.id },
  });
  invalidateUserSessionCache(auth.session.user.id);

  return NextResponse.json({ depot });
}
