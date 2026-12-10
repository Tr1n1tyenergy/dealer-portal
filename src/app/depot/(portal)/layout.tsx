import { resolveActorDepot } from "@/lib/depots/catalog";
import { listUserDepots } from "@/lib/depots/memberships";
import { unreadMessageCount } from "@/lib/messaging/service";
import { requireDepot } from "@/lib/session";
import { DepotPortalShell } from "@/components/depot/depot-portal-shell";
import { OrderLiveRefresh } from "@/components/orders/order-live-refresh";

/** Bell is nicety — never let messaging hold the depot shell (and splash) hostage. */
function unreadOrZero(userId: string): Promise<number> {
  return Promise.race([
    unreadMessageCount(userId).catch(() => 0),
    new Promise<number>((resolve) => setTimeout(() => resolve(0), 750)),
  ]);
}

export default async function DepotPortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireDepot();
  // Shell must paint fast: depot resolve (cached), memberships, and capped unread in parallel.
  const [depot, depots, notificationCount] = await Promise.all([
    resolveActorDepot(session.user.depotId),
    listUserDepots(session.user.id),
    unreadOrZero(session.user.id),
  ]);

  const activeDepotId = depot?.id ?? session.user.depotId ?? depots[0]?.id ?? null;

  return (
    <DepotPortalShell
      user={session.user}
      depotName={depot?.name ?? depots[0]?.name ?? "Depot & Operations"}
      notificationCount={notificationCount}
      depots={depots}
      activeDepotId={activeDepotId}
    >
      {activeDepotId ? <OrderLiveRefresh depotId={activeDepotId} /> : null}
      {children}
    </DepotPortalShell>
  );
}
