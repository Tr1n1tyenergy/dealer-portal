"use server";

import { revalidatePath } from "next/cache";
import { canUser } from "@/lib/permissions";
import { requireInternal } from "@/lib/session";
import {
  allocateCreditToOrder,
  listDealerCreditOverview,
  refreshDealerCredit,
} from "@/lib/credit/service";

export async function syncCustomerCreditsAction(formData: FormData): Promise<void> {
  const session = await requireInternal();
  if (!canUser(session.user, "customerCredit", "act")) return;
  const dealerId = String(formData.get("dealerOrganizationId") || "").trim();
  if (dealerId) {
    await refreshDealerCredit(dealerId).catch(() => null);
    revalidatePath(`/intelligence/retail/customer-credit/${dealerId}`);
  } else {
    await listDealerCreditOverview({ refreshAll: true, limit: 1 }).catch(() => null);
  }
  revalidatePath("/intelligence/retail/customer-credit");
}

export async function allocateCreditAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const session = await requireInternal();
  if (!canUser(session.user, "orders", "act") && !canUser(session.user, "customerCredit", "act")) {
    return { ok: false, message: "Permission denied." };
  }
  const orderId = String(formData.get("orderId") || "");
  const amountCents = Number(formData.get("amountCents") || 0);
  const idempotencyKey = String(formData.get("idempotencyKey") || `alloc:${orderId}:${amountCents}`);
  const result = await allocateCreditToOrder({ orderId, amountCents, idempotencyKey });
  revalidatePath(`/intelligence/retail/orders/${orderId}`);
  revalidatePath(`/intelligence/retail/orders/${orderId}/payment`);
  return { ok: result.ok, message: result.message };
}
