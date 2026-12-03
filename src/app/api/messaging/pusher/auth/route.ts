import { NextResponse } from "next/server";
import { requireMessagingApi, requireSessionApi, jsonError } from "@/lib/api-auth";
import { getPusherServer, pusherConfigured } from "@/lib/pusher/server";
import { assertParticipant } from "@/lib/messaging/service";
import { canSubscribeToOrder } from "@/lib/orders/live-access";
import { canUser } from "@/lib/permissions";
import { isStaffAccount } from "@/lib/access";
import { userDepotIds } from "@/lib/depots/memberships";

export async function POST(req: Request) {
  if (!pusherConfigured()) {
    return jsonError("Realtime is not configured (Pusher).", 503);
  }

  const form = await req.formData();
  const socketId = String(form.get("socket_id") ?? "");
  const channel = String(form.get("channel_name") ?? "");
  if (!socketId || !channel) return jsonError("Missing socket_id or channel_name", 400);

  const pusher = getPusherServer();
  if (!pusher) return jsonError("Pusher unavailable", 503);

  if (channel.startsWith("private-conversation-")) {
    const auth = await requireMessagingApi();
    if ("error" in auth) return auth.error;
    const conversationId = channel.replace("private-conversation-", "");
    const ok = await assertParticipant(conversationId, auth.session.user.id);
    if (!ok) return jsonError("Forbidden", 403);
    return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  }

  const sessionAuth = await requireSessionApi();
  if ("error" in sessionAuth) return sessionAuth.error;
  const user = sessionAuth.session.user;

  if (channel.startsWith("private-order-")) {
    const orderId = channel.replace("private-order-", "");
    const ok = await canSubscribeToOrder(user, orderId);
    if (!ok) return jsonError("Forbidden", 403);
    return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  }

  if (channel.startsWith("private-dealer-org-")) {
    const orgId = channel.replace("private-dealer-org-", "");
    if (user.accountType !== "DEALER" || user.dealerOrganizationId !== orgId) {
      return jsonError("Forbidden", 403);
    }
    return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  }

  if (channel.startsWith("private-depot-")) {
    const depotId = channel.replace("private-depot-", "");
    if (user.accountType !== "DEPOT") return jsonError("Forbidden", 403);
    if (user.role === "SUPER_ADMIN") {
      return NextResponse.json(pusher.authorizeChannel(socketId, channel));
    }
    const depotIds = await userDepotIds(user.id);
    const allowed = depotIds.length ? depotIds.includes(depotId) : user.depotId === depotId;
    if (!allowed) return jsonError("Forbidden", 403);
    return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  }

  if (channel === "private-staff-orders") {
    if (!isStaffAccount(user.accountType) || !canUser(user, "orders", "view")) {
      return jsonError("Forbidden", 403);
    }
    return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  }

  return jsonError("Unsupported channel", 403);
}
