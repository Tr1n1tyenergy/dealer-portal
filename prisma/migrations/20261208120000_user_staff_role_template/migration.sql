-- Link staff users to the custom role template they were invited with.
ALTER TABLE "User" ADD COLUMN "staffRoleTemplateId" TEXT;

CREATE INDEX "User_staffRoleTemplateId_idx" ON "User"("staffRoleTemplateId");

ALTER TABLE "User" ADD CONSTRAINT "User_staffRoleTemplateId_fkey" FOREIGN KEY ("staffRoleTemplateId") REFERENCES "StaffRoleTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
