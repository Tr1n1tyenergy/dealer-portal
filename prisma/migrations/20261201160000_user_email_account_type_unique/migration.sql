-- Allow one email across INTERNAL / DEALER / DEPOT access grants.
-- Still at most one row per (email, accountType).

DROP INDEX IF EXISTS "User_email_key";

CREATE UNIQUE INDEX "User_email_accountType_key" ON "User"("email", "accountType");
