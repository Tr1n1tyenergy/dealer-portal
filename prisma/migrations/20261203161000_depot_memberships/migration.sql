-- DepotMembership: one DEPOT user may manage many depots; User.depotId = active selection.
CREATE TABLE "DepotMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "depotId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepotMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DepotMembership_userId_depotId_key" ON "DepotMembership"("userId", "depotId");
CREATE INDEX "DepotMembership_userId_idx" ON "DepotMembership"("userId");
CREATE INDEX "DepotMembership_depotId_idx" ON "DepotMembership"("depotId");

ALTER TABLE "DepotMembership" ADD CONSTRAINT "DepotMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DepotMembership" ADD CONSTRAINT "DepotMembership_depotId_fkey" FOREIGN KEY ("depotId") REFERENCES "Depot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill from legacy User.depotId for depot accounts.
INSERT INTO "DepotMembership" ("id", "userId", "depotId", "createdAt")
SELECT gen_random_uuid()::text, u."id", u."depotId", CURRENT_TIMESTAMP
FROM "User" u
WHERE u."accountType" = 'DEPOT'
  AND u."depotId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "DepotMembership" m WHERE m."userId" = u."id" AND m."depotId" = u."depotId"
  );
