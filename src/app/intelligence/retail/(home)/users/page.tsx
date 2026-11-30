import { redirect } from "next/navigation";
import { RetailUsersClient } from "@/components/retail/retail-users-client";
import { canUser } from "@/lib/permissions";
import { requireInternal } from "@/lib/session";
import "@/app/intelligence/retail/retail-users.css";
import "@/app/intelligence/retail/retail-invite-header.css";

export default async function RetailUsersPage() {
  const session = await requireInternal();
  if (!canUser(session.user, "retailUsers", "view")) redirect("/intelligence/retail");
  return <RetailUsersClient />;
}
