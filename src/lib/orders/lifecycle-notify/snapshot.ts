import type { DealerOrderStatus, PaymentState, Prisma } from "@prisma/client";
import { statusLabel } from "@/lib/orders/stages";
import { stationDisplayName } from "@/lib/stations/display";
import { centsToAmount, paymentTotals, toCents } from "@/lib/orders/payments";
import type { LifecyclePayload } from "./types";

type OrderSnap = {
  id: string;
  reference: string;
  amountDue: string | null;
  odooQuotationNumber: string | null;
  dealerOrganization: { name: string };
  station: { name: string; tradingName?: string | null };
  depot?: { name: string } | null;
  lines: Array<{ product: string; quantityLitres: number }>;
  payments?: Array<{ amount: string; status: PaymentState | string }>;
  proforma?: { amount: string } | null;
  driverName?: string | null;
  truckRegistration?: string | null;
};

export function litresByProduct(lines: Array<{ product: string; quantityLitres: number }>) {
  let pms = 0;
  let ago = 0;
  for (const line of lines) {
    if (line.product === "PMS") pms += line.quantityLitres;
    if (line.product === "AGO") ago += line.quantityLitres;
  }
  return { pmsLitres: pms, agoLitres: ago };
}

export function buildLifecyclePayload(params: {
  order: OrderSnap;
  from?: DealerOrderStatus | string | null;
  to?: DealerOrderStatus | string | null;
  note?: string | null;
  payment?: {
    amount: string;
    bankReference?: string | null;
    method?: string | null;
  } | null;
  transport?: { driverName?: string | null; truckPlate?: string | null } | null;
  occurredAt?: Date;
}): LifecyclePayload {
  const { pmsLitres, agoLitres } = litresByProduct(params.order.lines);
  const totals = paymentTotals(
    params.order.proforma?.amount ?? params.order.amountDue,
    (params.order.payments ?? []).map((p) => ({
      amount: p.amount,
      status: p.status as PaymentState,
    }))
  );
  const fmt = (cents: number | null | undefined) =>
    cents == null ? null : centsToAmount(cents);

  return {
    orderReference: params.order.reference,
    dealerName: params.order.dealerOrganization.name,
    stationName: stationDisplayName(params.order.station),
    depotName: params.order.depot?.name ?? null,
    pmsLitres,
    agoLitres,
    amountDue: params.order.proforma?.amount ?? params.order.amountDue,
    paymentAmount: params.payment?.amount ?? null,
    bankReference: params.payment?.bankReference ?? null,
    paymentMethod: params.payment?.method ?? null,
    confirmedTotal: fmt(totals.confirmedCents),
    waitingTotal: fmt(totals.waitingCents),
    balanceRemaining: fmt(totals.balanceCents),
    odooQuotationNumber: params.order.odooQuotationNumber,
    truckPlate: params.transport?.truckPlate ?? params.order.truckRegistration ?? null,
    driverName: params.transport?.driverName ?? params.order.driverName ?? null,
    note: params.note ?? null,
    fromLabel: params.from ? statusLabel(params.from as DealerOrderStatus) : null,
    toLabel: params.to ? statusLabel(params.to as DealerOrderStatus) : null,
    occurredAt: (params.occurredAt ?? new Date()).toISOString(),
  };
}

export const lifecycleOrderInclude = {
  lines: true,
  dealerOrganization: { select: { name: true } },
  station: { select: { name: true, tradingName: true } },
  depot: { select: { name: true } },
  proforma: { select: { amount: true } },
  payments: { select: { amount: true, status: true } },
} satisfies Prisma.DealerOrderInclude;

/** Unused helper keeps toCents import available for callers that need raw cents. */
export function paymentAmountCents(amount: string): number | null {
  return toCents(amount);
}
