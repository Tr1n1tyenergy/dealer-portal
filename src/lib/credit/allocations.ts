import { prisma } from "@/lib/prisma";

/** Sum of COMMITTED credit allocations for an order (settlement A). */
export async function getCommittedAllocationCents(orderId: string): Promise<number> {
  const rows = await prisma.creditAllocation.findMany({
    where: { orderId, status: "COMMITTED" },
    select: { amountCents: true },
  });
  return rows.reduce((sum, r) => sum + Math.max(0, r.amountCents), 0);
}
