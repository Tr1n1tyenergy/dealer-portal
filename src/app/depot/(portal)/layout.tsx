import { ensureOperationalDepots, resolveActorDepot } from "@/lib/depots/catalog";
import { unreadMessageCount } from "@/lib/messaging/service";
import { requireDepot } from "@/lib/session";
import { DepotPortalShell } from "@/components/depot/depot-portal-shell";

export default async function DepotPortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireDepot();
  await ensureOperationalDepots();
  const depot = await resolveActorDepot(session.user.depotId);

  let notificationCount = 0;
  try {
    notificationCount = await unreadMessageCount(session.user.id);
  } catch {
    notificationCount = 0;
  }

  return (
    <DepotPortalShell
      user={session.user}
      depotName={depot?.name ?? "Depot & Operations"}
      notificationCount={notificationCount}
    >
      {children}
    </DepotPortalShell>
  );
}
