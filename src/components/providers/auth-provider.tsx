"use client";

import { useEffect } from "react";
import { SessionProvider } from "next-auth/react";

/**
 * next-auth logs CLIENT_FETCH_ERROR with console.error; Next.js 15 turns that into
 * the red overlay. Transient network/HMR/abort blips are not real auth failures —
 * demote those lines to warn. (Cannot import next-auth/utils/logger — not in package exports.)
 */
let consoleGuardInstalled = false;

function installTransientAuthConsoleGuard() {
  if (consoleGuardInstalled || typeof window === "undefined") return;
  consoleGuardInstalled = true;

  const stockError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = args[0];
    if (typeof first === "string" && first.includes("[next-auth][error][CLIENT_FETCH_ERROR]")) {
      const blob = args.map((a) => (typeof a === "string" ? a : "")).join(" ");
      if (/load failed|failed to fetch|networkerror|aborted|fetch failed/i.test(blob)) {
        console.warn("[next-auth][warn][CLIENT_FETCH_ERROR] transient session fetch", ...args.slice(1));
        return;
      }
    }
    stockError(...args);
  };
}

if (typeof window !== "undefined") {
  installTransientAuthConsoleGuard();
}

/**
 * Keep session fetches relative to the tab origin so a local port mismatch
 * (e.g. NEXTAUTH_URL=:3000 while browsing :3001) cannot break /api/auth/session.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    installTransientAuthConsoleGuard();
  }, []);

  return (
    <SessionProvider
      basePath="/api/auth"
      refetchOnWindowFocus={false}
      refetchInterval={60}
      refetchWhenOffline={false}
    >
      {children}
    </SessionProvider>
  );
}
