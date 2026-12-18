-- AlterTable
ALTER TABLE "DealerOrder" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PaymentRecord" ADD COLUMN     "dealerOrganizationId" TEXT;

-- AlterTable
ALTER TABLE "ProFormaInvoice" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "OrderAmendment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "fromVersion" INTEGER NOT NULL,
    "toVersion" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "beforeJson" TEXT NOT NULL,
    "afterJson" TEXT NOT NULL,
    "settlementJson" TEXT,
    "odooQuotationNumber" TEXT,
    "pfiNumber" TEXT,
    "pfiRevision" INTEGER,
    "bookingOutcome" TEXT,
    "financialOutcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderAmendment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderAmendmentProcess" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'QUEUED',
    "stageJson" TEXT NOT NULL DEFAULT '{}',
    "submissionJson" TEXT NOT NULL,
    "amendmentId" TEXT,
    "resultJson" TEXT,
    "requestedById" TEXT,
    "completedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderAmendmentProcess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProFormaInvoiceRevision" (
    "id" TEXT NOT NULL,
    "proformaId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "amount" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'KES',
    "subtotal" TEXT,
    "vatAmount" TEXT,
    "vatRate" TEXT,
    "documentPath" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amendmentId" TEXT,

    CONSTRAINT "ProFormaInvoiceRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderAmendment_orderId_createdAt_idx" ON "OrderAmendment"("orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderAmendment_orderId_toVersion_key" ON "OrderAmendment"("orderId", "toVersion");

-- CreateIndex
CREATE UNIQUE INDEX "OrderAmendmentProcess_idempotencyKey_key" ON "OrderAmendmentProcess"("idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderAmendmentProcess_orderId_status_idx" ON "OrderAmendmentProcess"("orderId", "status");

-- CreateIndex
CREATE INDEX "OrderAmendmentProcess_status_updatedAt_idx" ON "OrderAmendmentProcess"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "ProFormaInvoiceRevision_proformaId_idx" ON "ProFormaInvoiceRevision"("proformaId");

-- CreateIndex
CREATE UNIQUE INDEX "ProFormaInvoiceRevision_proformaId_revision_key" ON "ProFormaInvoiceRevision"("proformaId", "revision");

-- CreateIndex
CREATE INDEX "PaymentRecord_dealerOrganizationId_idx" ON "PaymentRecord"("dealerOrganizationId");

-- AddForeignKey
ALTER TABLE "OrderAmendment" ADD CONSTRAINT "OrderAmendment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAmendmentProcess" ADD CONSTRAINT "OrderAmendmentProcess_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProFormaInvoiceRevision" ADD CONSTRAINT "ProFormaInvoiceRevision_proformaId_fkey" FOREIGN KEY ("proformaId") REFERENCES "ProFormaInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
