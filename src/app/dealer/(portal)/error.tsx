"use client";

import { RouteError } from "@/components/ui/route-error";

export default function DealerPortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} homeHref="/dealer/dashboard" homeLabel="Back to home" />;
}
