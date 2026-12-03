import { ensureOperationalDepots, resolveActorDepot } from "@/lib/depots/catalog";
import { listUserDepots } from "@/lib/depots/memberships";
import { unreadMessageCount } from "@/lib/messaging/service";
import { requireDepot } from "@/lib/session";
import { DepotPortalShell } from "@/components/depot/depot-portal-shell";
import { OrderLiveRefresh } from "@/components/orders/order-live-refresh";

export default async function DepotPortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireDepot();
  await ensureOperationalDepots();
  const [depot, depots] = await Promise.all([
    resolveActorDepot(session.user.depotId),
    listUserDepots(session.user.id),
  ]);

  let notificationCount = 0;
  try {
    notificationCount = await unreadMessageCount(session.user.id);
  } catch {
    notificationCount = 0;
  }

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
