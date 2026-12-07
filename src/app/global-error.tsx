"use client";

import { RouteError } from "@/components/ui/route-error";
import "./globals.css";

/** The root layout itself failed: render a minimal document and end any pending view change. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <RouteError error={error} reset={reset} homeHref="/" homeLabel="Back to start" />
      </body>
    </html>
  );
}
