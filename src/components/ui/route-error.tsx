"use client";

import { useLayoutEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigation } from "@/lib/ui/navigation";
import { TrinityMark } from "./brand-loaders";
import "./route-error.css";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref: string;
  homeLabel: string;
};

/** Shown by a route's error.tsx: ends the pending view change as failed and offers a retry. */
export function RouteError({ error, reset, homeHref, homeLabel }: Props) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();

  // Layout effect: settle the transition as failed before the post-commit ready check runs.
  useLayoutEffect(() => {
    navigation.fail(error);
  }, [error]);

  const retry = () =>
    startRetry(() => {
      router.refresh();
      reset();
    });

  return (
    <div className="route-error" role="alert" data-route-error>
      <div className="route-error__card">
        <TrinityMark size={44} />
        <h2 className="route-error__title">This page could not load</h2>
        <p className="route-error__text">
          Something went wrong while preparing it. Try again, or head back and continue from there.
          {error.digest ? ` (Ref ${error.digest})` : null}
        </p>
        <div className="route-error__actions">
          <button type="button" className="route-error__btn" onClick={retry} disabled={retrying}>
            {retrying ? "Retrying…" : "Try again"}
          </button>
          <Link href={homeHref} className="route-error__btn route-error__btn--ghost">
            {homeLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
