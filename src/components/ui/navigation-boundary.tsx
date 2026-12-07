"use client";

import { useNavigationBoundary } from "@/lib/ui/navigation";

/** Drop into a custom Suspense fallback so the view loader waits for the content behind it. */
export function NavigationBoundary() {
  useNavigationBoundary();
  return null;
}
