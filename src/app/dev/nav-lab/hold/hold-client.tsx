"use client";

import { useEffect, useState } from "react";
import { useNavigationHold } from "@/lib/ui/navigation";

/** Page whose main content is client-fetched: the loader must wait for it. */
export function HoldClient({ ms }: { ms: number }) {
  const [data, setData] = useState<{ ms: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useNavigationHold("lab:data", Boolean(data) || failed);

  useEffect(() => {
    let live = true;
    fetch(`/dev/nav-lab/data?ms=${ms}`)
      .then((res) => res.json())
      .then((json) => live && setData(json))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [ms]);

  if (failed) return <p data-nav-ready="hold-failed">Could not load lab data.</p>;
  if (!data) return <p>Loading lab data…</p>;
  return (
    <section>
      <h1 data-nav-ready={`hold-${data.ms}`}>Client data arrived after {data.ms} ms</h1>
    </section>
  );
}
