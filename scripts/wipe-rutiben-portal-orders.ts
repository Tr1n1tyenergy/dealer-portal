/**
 * Wipe ALL Rutiben Agencies dealer-portal orders from Neon + cancel linked Odoo
 * quotations/payments those portal rows point at.
 *
 * Keeps the Rutiben dealer org / users / stations.
 * Refuses to cancel posted Odoo payments or confirmed (sale/done) sale.orders.
 *
 * Usage:
 *   npx tsx --env-file=.env.local --env-file=.env scripts/wipe-rutiben-portal-orders.ts
 *   npx tsx --env-file=.env.local --env-file=.env scripts/wipe-rutiben-portal-orders.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { LiveOdooClient } from "../src/lib/integrations/odoo/live-client";
import { ODOO_TRINITY } from "../src/lib/integrations/odoo/config";

const APPLY = process.argv.includes("--apply");
const M = ODOO_TRINITY.models;
const prisma = new PrismaClient();

type SaleRow = { id: number; name: string; state: string; amount_total: number; client_order_ref: string | false };
type PayRow = { id: number; name: string; state: string; amount: number; ref: string | false };

type OdooExec = {
  timeoutMs: number;
  execute: <T>(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>) => Promise<T>;
};

/** Build an Odoo OR domain from leaf conditions: `| | A B C`. */
function orConditions(conditions: unknown[][]): unknown[] {
  if (conditions.length === 0) return [];
  if (conditions.length === 1) return [conditions[0]!];
  const domain: unknown[] = [];
  for (let i = 0; i < conditions.length - 1; i++) domain.push("|");
  domain.push(...conditions);
  return domain;
}

async function main() {
  const org = await prisma.dealerOrganization.findFirst({
    where: { OR: [{ code: "RUTIBEN" }, { name: { contains: "RUTIBEN", mode: "insensitive" } }] },
    select: { id: true, code: true, name: true },
  });
  if (!org) {
    console.error("No Rutiben dealer organization found.");
    process.exit(1);
  }

  const orders = await prisma.dealerOrder.findMany({
    where: { dealerOrganizationId: org.id },
    orderBy: { createdAt: "asc" },
    include: {
      payments: {
        select: {
          id: true,
          amount: true,
          status: true,
          odooPaymentId: true,
          odooState: true,
          bankReference: true,
          method: true,
        },
      },
      documents: { select: { id: true, kind: true } },
      proforma: { select: { number: true } },
    },
  });

  console.log(`\nRutiben org: ${org.code} / ${org.name} (${org.id})`);
  console.log(`Portal orders: ${orders.length}${APPLY ? " — APPLY" : " — dry-run"}`);
  for (const o of orders) {
    console.log(
      `  ${o.reference}  status=${o.status}  amountDue=${o.amountDue ?? "—"}  odoo=${o.odooQuotationNumber ?? o.odooQuotationId ?? "—"}  payments=${o.payments.length}  docs=${o.documents.length}  pfi=${o.proforma?.number ?? "—"}`
    );
    for (const p of o.payments) {
      console.log(
        `    pay ${p.id}  ${p.status}  ${p.amount}  odooPayment=${p.odooPaymentId ?? "—"} (${p.odooState ?? "—"})`
      );
    }
  }

  const odoo = new LiveOdooClient() as unknown as OdooExec;
  odoo.timeoutMs = 45_000;
  const exec = odoo.execute.bind(odoo);

  const refs = orders.map((o) => o.reference);
  const quotationIds = [
    ...new Set(
      orders
        .map((o) => (o.odooQuotationId ? Number(o.odooQuotationId) : NaN))
        .filter((n) => Number.isFinite(n) && n > 0)
    ),
  ];
  const paymentIds = [
    ...new Set(orders.flatMap((o) => o.payments.map((p) => p.odooPaymentId).filter((id): id is number => typeof id === "number"))),
  ];

  const saleConditions: unknown[][] = [];
  if (quotationIds.length) saleConditions.push(["id", "in", quotationIds]);
  for (const ref of refs) {
    saleConditions.push(["client_order_ref", "ilike", `%${ref}%`]);
    saleConditions.push(["origin", "ilike", `%${ref}%`]);
  }

  let sales: SaleRow[] = [];
  if (saleConditions.length) {
    sales = await exec<SaleRow[]>(M.saleOrder, "search_read", [orConditions(saleConditions)], {
      fields: ["id", "name", "state", "amount_total", "client_order_ref"],
      limit: 200,
    });
  }

  const payConditions: unknown[][] = [];
  if (paymentIds.length) payConditions.push(["id", "in", paymentIds]);
  for (const ref of refs) {
    payConditions.push(["ref", "ilike", `%${ref}%`]);
  }

  let payments: PayRow[] = [];
  if (payConditions.length) {
    payments = await exec<PayRow[]>(M.payment, "search_read", [orConditions(payConditions)], {
      fields: ["id", "name", "state", "amount", "ref"],
      limit: 200,
    });
  }

  console.log(`\nLinked Odoo sale.orders (${sales.length}):`);
  for (const s of sales) {
    console.log(`  ${s.name} id=${s.id} state=${s.state} total=${s.amount_total} ref=${s.client_order_ref || "—"}`);
  }
  console.log(`Linked Odoo account.payments (${payments.length}):`);
  for (const p of payments) {
    console.log(`  ${p.name} id=${p.id} state=${p.state} amount=${p.amount} ref=${p.ref || "—"}`);
  }

  if (!APPLY) {
    console.log("\nDry-run only. Re-run with --apply to cancel Odoo artefacts and delete portal orders.");
    return;
  }

  for (const p of payments) {
    if (p.state === "cancel" || p.state === "cancelled") {
      console.log(`skip payment ${p.name} already ${p.state}`);
      continue;
    }
    if (p.state === "posted" || p.state === "paid" || p.state === "reconciled") {
      console.warn(`REFUSING posted payment ${p.name} (${p.state})`);
      continue;
    }
    try {
      await exec(M.payment, "action_cancel", [[p.id]]);
      console.log(`cancelled payment ${p.name} (${p.id})`);
    } catch (err) {
      console.warn(`payment cancel failed ${p.name}:`, err);
      try {
        await exec(M.payment, "unlink", [[p.id]]);
        console.log(`unlinked payment ${p.name} (${p.id})`);
      } catch (err2) {
        console.warn(`payment unlink failed ${p.name}:`, err2);
      }
    }
  }

  for (const s of sales) {
    if (s.state === "cancel") {
      console.log(`skip sale ${s.name} already cancel`);
      continue;
    }
    if (s.state === "sale" || s.state === "done") {
      console.warn(`REFUSING confirmed sale ${s.name} (${s.state})`);
      continue;
    }
    try {
      await exec(M.saleOrder, "action_cancel", [[s.id]]);
      console.log(`cancelled sale ${s.name} (${s.id}) was ${s.state}`);
    } catch (err) {
      console.warn(`sale cancel failed ${s.name}:`, err);
      try {
        await exec(M.saleOrder, "unlink", [[s.id]]);
        console.log(`unlinked sale ${s.name} (${s.id})`);
      } catch (err2) {
        console.warn(`sale unlink failed ${s.name}:`, err2);
      }
    }
  }

  const orderIds = orders.map((o) => o.id);
  if (orderIds.length) {
    await prisma.supportTicket.updateMany({
      where: { relatedOrderId: { in: orderIds } },
      data: { relatedOrderId: null },
    });
    const deleted = await prisma.dealerOrder.deleteMany({ where: { id: { in: orderIds } } });
    console.log(`\nDeleted ${deleted.count} Rutiben portal dealer orders.`);
  }

  const remaining = await prisma.dealerOrder.count({ where: { dealerOrganizationId: org.id } });
  console.log(`Remaining Rutiben portal orders: ${remaining}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
