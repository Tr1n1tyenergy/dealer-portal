"use client";

import { RouteError } from "@/components/ui/route-error";

export default function NavLabError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} homeHref="/dev/nav-lab" homeLabel="Back to lab" />;
}
