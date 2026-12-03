"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getPusherClient, pusherClientConfigured } from "@/lib/pusher/client";
import {
  dealerPortalChannel,
  depotPortalChannel,
  orderChannel,
  staffOrdersChannel,
} from "@/lib/pusher/server-channels";

/**
 * Soft-refreshes the current RSC page when an order changes on another portal.
 * Pass exactly one of orderId / dealerOrganizationId / depotId, or staff.
 */
export function OrderLiveRefresh(props: {
  orderId?: string;
  dealerOrganizationId?: string;
  depotId?: string;
  staff?: boolean;
}) {
  const router = useRouter();
  const { orderId, dealerOrganizationId, depotId, staff } = props;

  useEffect(() => {
    if (!pusherClientConfigured()) return;
    const client = getPusherClient();
    if (!client) return;

    const channelName = orderId
      ? orderChannel(orderId)
      : dealerOrganizationId
        ? dealerPortalChannel(dealerOrganizationId)
        : depotId
          ? depotPortalChannel(depotId)
          : staff
            ? staffOrdersChannel()
            : null;
    if (!channelName) return;

    const channel = client.subscribe(channelName);
    const onUpdate = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    channel.bind("order:update", onUpdate);
    return () => {
      channel.unbind("order:update", onUpdate);
      client.unsubscribe(channelName);
    };
  }, [router, orderId, dealerOrganizationId, depotId, staff]);

  return null;
}
