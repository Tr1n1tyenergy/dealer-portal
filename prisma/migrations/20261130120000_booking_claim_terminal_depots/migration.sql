-- Book order claims the order while it runs in Odoo, so two clicks cannot create two invoices.
ALTER TABLE "DealerOrder" ADD COLUMN IF NOT EXISTS "bookingStartedAt" TIMESTAMP(3);

-- One depot per loading terminal. The code is the Odoo warehouse code, which is how a booked
-- order finds its depot (src/lib/integrations/odoo/quotation-contract.ts LOADING_WAREHOUSES).
INSERT INTO "Depot" ("id", "name", "code") VALUES
  ('depot-kpced', 'KPC Eldoret Terminal', 'KPCED'),
  ('depot-kpcnk', 'KPC Nakuru Terminal', 'KPCNK'),
  ('depot-kpcks', 'KPC Kisumu Terminal', 'KPCKS'),
  ('depot-lakeo', 'Lake Oil Group (Nairobi)', 'LakeO')
ON CONFLICT ("code") DO NOTHING;
