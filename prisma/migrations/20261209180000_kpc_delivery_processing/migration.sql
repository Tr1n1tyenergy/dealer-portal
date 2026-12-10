-- KPC delivery draft + durable delivery processing orchestration
CREATE TABLE "OrderKpcDeliveryDraft" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "linesJson" TEXT NOT NULL DEFAULT '[]',
    "bolStoragePath" TEXT,
    "bolFileName" TEXT,
    "bolByteSize" INTEGER,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderKpcDeliveryDraft_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderKpcDeliveryDraft_orderId_key" ON "OrderKpcDeliveryDraft"("orderId");

ALTER TABLE "OrderKpcDeliveryDraft" ADD CONSTRAINT "OrderKpcDeliveryDraft_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OrderDeliveryProcess" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'QUEUED',
    "stageJson" TEXT NOT NULL DEFAULT '{}',
    "submissionJson" TEXT NOT NULL,
    "odooPickingId" INTEGER,
    "odooInvoiceId" INTEGER,
    "odooInvoiceNumber" TEXT,
    "etimsInvoiceNumber" TEXT,
    "etimsReceiptNumber" TEXT,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "successAckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderDeliveryProcess_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderDeliveryProcess_idempotencyKey_key" ON "OrderDeliveryProcess"("idempotencyKey");
CREATE INDEX "OrderDeliveryProcess_orderId_status_idx" ON "OrderDeliveryProcess"("orderId", "status");
CREATE INDEX "OrderDeliveryProcess_status_updatedAt_idx" ON "OrderDeliveryProcess"("status", "updatedAt");

ALTER TABLE "OrderDeliveryProcess" ADD CONSTRAINT "OrderDeliveryProcess_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
