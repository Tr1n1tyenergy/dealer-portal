import { prisma } from "@/lib/prisma";
import {
  dealerPortalChannel,
  depotPortalChannel,
  orderChannel,
  staffOrdersChannel,
} from "@/lib/pusher/server-channels";
import { getPusherServer } from "@/lib/pusher/server";

/**
 * Notify every open dealer / staff / depot view that this order changed.
 * Best-effort: Pusher outages must not fail the booking or action.
 */
export async function notifyOrderChanged(orderId: string) {
  if (!orderId) return;
  const pusher = getPusherServer();
  if (!pusher) return;

  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      dealerOrganizationId: true,
      depotId: true,
      updatedAt: true,
    },
  });
  if (!order) return;

  const payload = {
    orderId: order.id,
    status: order.status,
    at: order.updatedAt.toISOString(),
  };

  const channels = [orderChannel(order.id), staffOrdersChannel(), dealerPortalChannel(order.dealerOrganizationId)];
  if (order.depotId) channels.push(depotPortalChannel(order.depotId));

  await Promise.all(
    channels.map((channel) =>
      pusher.trigger(channel, "order:update", payload).catch((error: unknown) => {
        console.warn(
          `[pusher] order:update not delivered on ${channel}:`,
          error instanceof Error ? error.message : error
        );
      })
    )
  );
}
