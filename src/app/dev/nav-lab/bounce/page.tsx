import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Redirects straight back to the lab home — the "sent back where you started" case. */
export default async function BouncePage() {
  await new Promise((resolve) => setTimeout(resolve, 400));
  redirect("/dev/nav-lab");
}
