-- Standalone advance payments. Existing order payments keep their order link.
-- Additive only: orderId becomes optional, new columns default so current rows stay valid.

CREATE TYPE "PaymentKind" AS ENUM ('ORDER', 'ADVANCE');

ALTER TABLE "PaymentRecord" ALTER COLUMN "orderId" DROP NOT NULL;
ALTER TABLE "PaymentRecord" ADD COLUMN "kind" "PaymentKind" NOT NULL DEFAULT 'ORDER';
ALTER TABLE "PaymentRecord" ADD COLUMN "reference" TEXT;
ALTER TABLE "PaymentRecord" ADD COLUMN "stationId" TEXT;
ALTER TABLE "PaymentRecord" ADD COLUMN "submittedAmount" TEXT;

CREATE UNIQUE INDEX "PaymentRecord_reference_key" ON "PaymentRecord"("reference");
CREATE INDEX "PaymentRecord_kind_status_idx" ON "PaymentRecord"("kind", "status");
CREATE INDEX "PaymentRecord_stationId_idx" ON "PaymentRecord"("stationId");

ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_dealerOrganizationId_fkey" FOREIGN KEY ("dealerOrganizationId") REFERENCES "DealerOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AdvancePaymentSequence" (
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "AdvancePaymentSequence_pkey" PRIMARY KEY ("year")
);

-- Advance-payment emails have no order. Existing order events keep their orderId.
ALTER TABLE "OrderLifecycleEvent" ALTER COLUMN "orderId" DROP NOT NULL;
