import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function RedirectPage() {
  redirect("/dev/nav-lab/slow/500");
}
