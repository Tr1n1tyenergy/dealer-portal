import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/session";

/** Legacy Executive Platform settings URL — send to Stations & Pricing. */
export default async function AdminSettingsRedirectPage() {
  await requirePermission("settings", "view");
  redirect("/intelligence/retail/settings?tab=stations");
}
