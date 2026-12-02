import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageLoader } from "@/components/ui/brand-loaders";
import { requireDealer } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import {
  dealerOrderViewWhere,
  parseDealerOrderView,
  toDealerOrderRow,
} from "@/lib/orders/dealer-views";
import { OrdersManagement } from "@/components/dealer/orders-management";
import { DealerHeroActions } from "@/components/dealer/dealer-hero-actions";
import { PayPfiProvider } from "@/components/dealer/pay-pfi-context";
import { loadOwedPfis } from "@/lib/dealer/owed-pfis";
import { payPfiForOrder } from "@/lib/dealer/pay-pfi";
import { DealerHeroMedia } from "@/components/dealer/dealer-hero-media";
import "../../dealer-orders.css";
import "../../dealer-portal-hero.css";

/**
 * My Orders: every order of the dealer, newest first, with tabs for orders needing payment,
 * orders with a PFI and orders on their way (`?view=`). `?q=` pre-fills the search.
 */
export default function MyOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string; view?: string | string[]; q?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Orders" />}>
      <MyOrdersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MyOrdersContent({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string; view?: string | string[]; q?: string | string[] }>;
}) {
  const session = await requireDealer();
  const { submitted, view: rawView, q: rawQuery } = await searchParams;

  if (submitted) {
    redirect(`/dealer/orders/${submitted}`);
  }

  const orgId = session.user.dealerOrganizationId!;
  const view = parseDealerOrderView(rawView);
  const query = (typeof rawQuery === "string" ? rawQuery : "").trim().slice(0, 100);

  const [orders, totalOrders, owed] = await Promise.all([
    prisma.dealerOrder.findMany({
      where: { dealerOrganizationId: orgId, ...dealerOrderViewWhere(view) },
      select: {
        id: true,
        reference: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        station: { select: { name: true } },
        lines: { select: { product: true, quantityLitres: true } },
        amountDue: true,
        odooQuotationNumber: true,
        proforma: { select: { id: true, number: true, amount: true, subtotal: true, vatAmount: true, vatRate: true } },
        payments: { select: { amount: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.dealerOrder.count({ where: { dealerOrganizationId: orgId } }),
    // Read again here: the layout keeps its own from the first load while the dealer moves between pages.
    loadOwedPfis(orgId),
  ]);

  // A row is payable when its PFI still has money owed; Needs Payment shows only those.
  const rows = orders
    .map((o) => ({ ...toDealerOrderRow(o), payable: payPfiForOrder({ ...o, dealerOrganization: { name: "" } }) != null }))
    .filter((row) => view !== "payment" || row.payable);

  return (
    <div className="do">
      <section className="do__hero">
        <DealerHeroMedia />
        <div className="do__hero-veil" aria-hidden />
        <div className="do__hero-inner">
          <div className="do__eyebrow">
            <span className="do__eyebrow-line" aria-hidden />
            <span className="do__eyebrow-text">Orders</span>
          </div>
          <h1>Your Orders</h1>
          <p>Every fuel order from submission to delivery.</p>
          <PayPfiProvider owed={owed}>
            <DealerHeroActions />
          </PayPfiProvider>
        </div>
      </section>

      <OrdersManagement
        key={`${view}:${query}`}
        view={view}
        orders={rows}
        accountEmpty={totalOrders === 0}
        initialQuery={query}
      />
    </div>
  );
}
