-- Per-truck release tracking for depot operations
ALTER TABLE "DealerOrderTransport" ADD COLUMN IF NOT EXISTS "releasedAt" TIMESTAMP(3);
ALTER TABLE "DealerOrderTransport" ADD COLUMN IF NOT EXISTS "releasedById" TEXT;

-- Depot-origin support tickets (enum value; ignore if already present)
DO $$ BEGIN
  ALTER TYPE "SupportTicketOrigin" ADD VALUE 'DEPOT';
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "depotId" TEXT;

CREATE INDEX IF NOT EXISTS "SupportTicket_depotId_updatedAt_idx" ON "SupportTicket"("depotId", "updatedAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupportTicket_depotId_fkey'
  ) THEN
    ALTER TABLE "SupportTicket"
      ADD CONSTRAINT "SupportTicket_depotId_fkey"
      FOREIGN KEY ("depotId") REFERENCES "Depot"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
