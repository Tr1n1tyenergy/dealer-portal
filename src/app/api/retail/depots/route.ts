import { NextResponse } from "next/server";
import { requirePermissionApi } from "@/lib/api-auth";
import { listInviteDepots } from "@/lib/depots/catalog";

/** Operational depots for the Depot Manager invite picker. */
export async function GET() {
  const auth = await requirePermissionApi("retailUsers", "view");
  if ("error" in auth) return auth.error;

  const depots = await listInviteDepots();
  return NextResponse.json({ depots });
}
