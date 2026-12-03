import { prisma } from "@/lib/prisma";
import { canUser } from "@/lib/permissions";
import { isStaffAccount } from "@/lib/access";
import { userDepotIds } from "@/lib/depots/memberships";

type Viewer = {
  id: string;
  accountType?: string | null;
  role?: string | null;
  permissions?: string | null;
  dealerOrganizationId?: string | null;
  depotId?: string | null;
};

/** Whether this session may subscribe to private-order-{id}. */
export async function canSubscribeToOrder(viewer: Viewer, orderId: string): Promise<boolean> {
  const order = await prisma.dealerOrder.findUnique({
    where: { id: orderId },
    select: { dealerOrganizationId: true, depotId: true },
  });
  if (!order) return false;

  if (viewer.accountType === "DEALER") {
    return Boolean(viewer.dealerOrganizationId) && viewer.dealerOrganizationId === order.dealerOrganizationId;
  }
  if (viewer.accountType === "DEPOT") {
    if (viewer.role === "SUPER_ADMIN") return true;
    if (!order.depotId) return false;
    const depotIds = await userDepotIds(viewer.id);
    if (depotIds.length) return depotIds.includes(order.depotId);
    return Boolean(viewer.depotId) && viewer.depotId === order.depotId;
  }
  if (isStaffAccount(viewer.accountType)) {
    return canUser(viewer, "orders", "view");
  }
  return false;
}
