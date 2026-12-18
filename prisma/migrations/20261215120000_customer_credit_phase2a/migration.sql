-- Phase 2A: Customer credit snapshots, transaction audit, and order allocations.

CREATE TYPE "CreditVerificationStatus" AS ENUM ('VERIFIED', 'UNAVAILABLE', 'STALE');

CREATE TYPE "CustomerCreditTxnType" AS ENUM (
  'AMENDMENT_SURPLUS',
  'OVERPAYMENT_SURPLUS',
  'ALLOCATION',
  'RELEASE',
  'REVERSAL',
  'OPENING_SNAPSHOT',
  'DEPOSIT_SYNC'
);

CREATE TYPE "CreditAllocationStatus" AS ENUM ('PENDING', 'COMMITTED', 'RELEASED', 'FAILED');

CREATE TABLE "CreditVerificationSnapshot" (
    "id" TEXT NOT NULL,
    "dealerOrganizationId" TEXT NOT NULL,
    "odooPartnerId" INTEGER NOT NULL,
    "status" "CreditVerificationStatus" NOT NULL DEFAULT 'UNAVAILABLE',
    "availableCents" INTEGER NOT NULL DEFAULT 0,
    "reservedCents" INTEGER NOT NULL DEFAULT 0,
    "creditAvailableCents" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'KES',
    "message" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditVerificationSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerCreditTransaction" (
    "id" TEXT NOT NULL,
    "dealerOrganizationId" TEXT NOT NULL,
    "odooPartnerId" INTEGER NOT NULL,
    "type" "CustomerCreditTxnType" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "orderId" TEXT,
    "paymentId" TEXT,
    "odooPaymentId" INTEGER,
    "odooLedgerId" INTEGER,
    "odooSaleOrderId" INTEGER,
    "odooSourceRef" TEXT,
    "note" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerCreditTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CreditAllocation" (
    "id" TEXT NOT NULL,
    "dealerOrganizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "odooPartnerId" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" "CreditAllocationStatus" NOT NULL DEFAULT 'PENDING',
    "odooLedgerId" INTEGER,
    "odooSaleOrderId" INTEGER,
    "failureMessage" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "committedAt" TIMESTAMP(3),

    CONSTRAINT "CreditAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CreditVerificationSnapshot_dealerOrganizationId_odooPartnerId_key" ON "CreditVerificationSnapshot"("dealerOrganizationId", "odooPartnerId");
CREATE INDEX "CreditVerificationSnapshot_odooPartnerId_idx" ON "CreditVerificationSnapshot"("odooPartnerId");
CREATE INDEX "CreditVerificationSnapshot_status_idx" ON "CreditVerificationSnapshot"("status");

CREATE UNIQUE INDEX "CustomerCreditTransaction_idempotencyKey_key" ON "CustomerCreditTransaction"("idempotencyKey");
CREATE INDEX "CustomerCreditTransaction_dealerOrganizationId_createdAt_idx" ON "CustomerCreditTransaction"("dealerOrganizationId", "createdAt");
CREATE INDEX "CustomerCreditTransaction_odooPartnerId_createdAt_idx" ON "CustomerCreditTransaction"("odooPartnerId", "createdAt");
CREATE INDEX "CustomerCreditTransaction_orderId_idx" ON "CustomerCreditTransaction"("orderId");
CREATE INDEX "CustomerCreditTransaction_type_idx" ON "CustomerCreditTransaction"("type");

CREATE UNIQUE INDEX "CreditAllocation_idempotencyKey_key" ON "CreditAllocation"("idempotencyKey");
CREATE INDEX "CreditAllocation_orderId_status_idx" ON "CreditAllocation"("orderId", "status");
CREATE INDEX "CreditAllocation_dealerOrganizationId_status_idx" ON "CreditAllocation"("dealerOrganizationId", "status");
CREATE INDEX "CreditAllocation_odooPartnerId_status_idx" ON "CreditAllocation"("odooPartnerId", "status");

ALTER TABLE "CreditVerificationSnapshot" ADD CONSTRAINT "CreditVerificationSnapshot_dealerOrganizationId_fkey" FOREIGN KEY ("dealerOrganizationId") REFERENCES "DealerOrganization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerCreditTransaction" ADD CONSTRAINT "CustomerCreditTransaction_dealerOrganizationId_fkey" FOREIGN KEY ("dealerOrganizationId") REFERENCES "DealerOrganization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerCreditTransaction" ADD CONSTRAINT "CustomerCreditTransaction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CreditAllocation" ADD CONSTRAINT "CreditAllocation_dealerOrganizationId_fkey" FOREIGN KEY ("dealerOrganizationId") REFERENCES "DealerOrganization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditAllocation" ADD CONSTRAINT "CreditAllocation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
