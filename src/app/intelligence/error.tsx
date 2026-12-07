"use client";

import { RouteError } from "@/components/ui/route-error";

export default function IntelligenceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} homeHref="/intelligence/dashboard" homeLabel="Back to dashboard" />;
}
