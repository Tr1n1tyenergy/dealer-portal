-- CreateTable
CREATE TABLE "OdooNote" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "model" TEXT NOT NULL,
    "resId" INTEGER NOT NULL,
    "authorUserId" TEXT,
    "authorEmail" TEXT,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "postedAt" TIMESTAMP(3),
    "odooMessageId" INTEGER,
    "authorMatched" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OdooNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OdooNote_dedupeKey_key" ON "OdooNote"("dedupeKey");

-- CreateIndex
CREATE INDEX "OdooNote_status_nextAttemptAt_idx" ON "OdooNote"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "OdooNote_orderId_idx" ON "OdooNote"("orderId");

-- AddForeignKey
ALTER TABLE "OdooNote" ADD CONSTRAINT "OdooNote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

