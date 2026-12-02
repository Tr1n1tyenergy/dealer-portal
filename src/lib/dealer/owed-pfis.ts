import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { DEALER_PAYABLE_STATUSES, toPayPfiProps } from "./pay-pfi";

/** Every PFI the dealer still owes money on, oldest first. One query per request, shared by the shell and its pages. */
export const loadOwedPfis = cache(async (dealerOrganizationId: string) => {
  const orders = await prisma.dealerOrder.findMany({
    where: { dealerOrganizationId, status: { in: DEALER_PAYABLE_STATUSES }, proforma: { isNot: null } },
    select: {
      id: true,
      reference: true,
      amountDue: true,
      odooQuotationNumber: true,
      station: { select: { name: true } },
      proforma: { select: { number: true, amount: true, subtotal: true, vatAmount: true, vatRate: true } },
      payments: { select: { amount: true, status: true } },
      dealerOrganization: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  // An order whose payments all wait for checking has no balance left.
  return orders.map((o) => toPayPfiProps(o)).filter((props) => props != null);
});
