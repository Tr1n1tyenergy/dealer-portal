import { NextResponse } from "next/server";
import { requireMessagingApi } from "@/lib/api-auth";
import { listDirectory } from "@/lib/messaging/service";
import { stationDisplayNameOrNull } from "@/lib/stations/display";

export async function GET() {
  const auth = await requireMessagingApi();
  if ("error" in auth) return auth.error;

  const users = await listDirectory(auth.session.user.id);
  return NextResponse.json({
    users: users.map((u) => {
      const station = u.dealerOrganization?.stations?.[0];
      const displayName =
        u.dealerOrganization?.name ||
        stationDisplayNameOrNull(station) ||
        `${u.firstName} ${u.lastName}`;
      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        accountType: u.accountType,
        email: u.email,
        displayName,
      };
    }),
  });
}
