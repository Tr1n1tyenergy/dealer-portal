import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PaymentReviewEditor, PaymentReviewFrame } from "@/components/staff/payment-review";
import { resolveOdooPartnerId } from "@/lib/dealers/registry";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import { ODOO_KES_CURRENCY_ID, odooPaymentsEnabled } from "@/lib/integrations/odoo/config";
import { nairobiToday } from "@/lib/orders/order-input";
import { buildReceiptPreview, receiptJournals } from "@/lib/orders/receipt-preview";
import { bankAccountByNumber } from "@/lib/orders/payments";
import { canUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireInternal } from "@/lib/session";
import { stationDisplayName } from "@/lib/stations/display";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-payment-confirm.css";

export const maxDuration = 300;

const when = (at: Date | null | undefined) =>
  at
    ? at.toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Nairobi",
      })
    : "Not recorded";

export default async function AdvancePaymentReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ paymentId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireInternal();
  if (!canUser(session.user, "customerCredit", "view") && !canUser(session.user, "orders", "view")) {
    redirect("/intelligence/retail");
  }
  const mayAct = canUser(session.user, "customerCredit", "act") || canUser(session.user, "orders", "act");
  const { paymentId } = await params;
  const query = await searchParams;

  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: {
      dealerOrganization: true,
      station: true,
    },
  });
  if (!payment || payment.kind !== "ADVANCE" || !payment.dealerOrganization) notFound();

  const submitter = payment.submittedById
    ? await prisma.user.findUnique({
        where: { id: payment.submittedById },
        select: { firstName: true, lastName: true, email: true },
      })
    : null;
  const submitterName = submitter
    ? [submitter.firstName, submitter.lastName].filter(Boolean).join(" ") || submitter.email
    : null;

  const account = bankAccountByNumber(payment.bankAccountNumber);
  const partnerId = resolveOdooPartnerId(payment.station?.odooPartnerId, payment.dealerOrganization.odooPartnerId);
  const partnerExternalId =
    payment.station?.odooPartnerExternalId ?? payment.dealerOrganization.odooPartnerExternalId ?? null;
  const automatic = odooPaymentsEnabled();
  const preview = buildReceiptPreview({
    method: "MANUAL",
    amount: payment.amount,
    bankReference: payment.bankReference,
    accountNumber: payment.bankAccountNumber,
    dealerName: payment.dealerOrganization.name,
    partnerId,
    partnerExternalId,
    accountingDate: nairobiToday(),
    transactionDate: payment.paymentDate
      ? payment.paymentDate.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" })
      : null,
    automaticReceipting: automatic,
  });
  const journals = receiptJournals();
  const issues = preview.blockers.filter(
    (item) => !item.startsWith("Automatic receipting is off") && !/bank reference|configured bank/i.test(item)
  );
  const open = payment.status === "SUBMITTED" || payment.status === "VERIFICATION";
  const back = "/intelligence/retail/customer-credit?tab=advance";
  const station = payment.station ? stationDisplayName(payment.station) : "Customer account";
  let currencies = [{ id: ODOO_KES_CURRENCY_ID, code: "KES" }];
  try {
    const loaded = await getOdooClient().listCurrencies();
    if (loaded.length) currencies = loaded;
  } catch {
    currencies = [{ id: ODOO_KES_CURRENCY_ID, code: "KES" }];
  }

  const errorText =
    query.error === "duplicate"
      ? "That bank reference is already used on another payment."
      : query.error === "odoo"
        ? payment.odooError || "Odoo did not receipt this payment. It is still awaiting verification."
        : query.error === "stale"
          ? "This payment was already reviewed. Refresh the list before trying again."
          : query.error
            ? "Enter a valid amount, bank reference, currency and journal before confirming."
            : null;

  const reference = payment.reference ?? payment.id;

  return (
    <PaymentReviewFrame
      dealerName={payment.dealerOrganization.name}
      stationName={station}
      backHref={back}
      backLabel={`Back to advance payment ${reference}`}
      lede="Review the payment details and see how they will be recorded in the Accounts module (Odoo)."
      crumbs={
        <>
          <Link href="/intelligence/retail/customer-credit">Customer Credit</Link>
          {" › "}
          <Link href={back}>Advance Payments</Link>
          {" › "}
          {reference}
        </>
      }
    >
      {errorText ? <p className="spr-warn">{errorText}</p> : null}
      {payment.reviewNote && !open ? <p className="spr-status">{payment.reviewNote}</p> : null}
      <PaymentReviewEditor
        context="advance"
        orderId=""
        paymentId={payment.id}
        back={back}
        open={open}
        mayAct={mayAct}
        automatic={automatic}
        customerLinked={partnerId != null || Boolean(partnerExternalId)}
        dealerName={payment.dealerOrganization.name}
        sentOn={when(payment.createdAt)}
        submitterName={submitterName}
        dealerNote={payment.note}
        methodLabel="Manual"
        accountingDate={preview.rows.find((row) => row.label === "Date")?.value ?? nairobiToday()}
        amount={payment.amount}
        submittedAmount={payment.submittedAmount}
        bankReference={payment.bankReference ?? ""}
        journalId={account?.odoo.journalId ?? journals[0]?.journalId ?? 0}
        currencyId={ODOO_KES_CURRENCY_ID}
        journals={journals}
        currencies={currencies}
        totalCents={null}
        confirmedCents={0}
        otherWaitingCents={0}
        odooError={payment.odooError}
        issues={issues}
        dateNote={preview.dateNote}
        mappingNote={
          automatic
            ? "These values will be posted in Odoo as a customer receipt with no sale order. You can change the amount, currency, bank reference and journal before confirming."
            : "These values are a preview. Automatic posting is currently unavailable."
        }
      />
    </PaymentReviewFrame>
  );
}
