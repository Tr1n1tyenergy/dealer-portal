import { NextResponse } from "next/server";
import { jsonError, requireDealerOrDepotApi } from "@/lib/api-auth";
import { getTicketForDealer, getTicketForDepot } from "@/lib/support/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireDealerOrDepotApi();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const user = auth.session.user;

  try {
    const ticket =
      user.accountType === "DEPOT"
        ? await getTicketForDepot(id, user.depotId!, user.id)
        : await getTicketForDealer(id, user.dealerOrganizationId!);
    return NextResponse.json({ ticket });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Not found", 404);
  }
}
