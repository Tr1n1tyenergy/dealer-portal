"use client";

import { useRouter } from "next/navigation";

function pushCreditQuery(router: ReturnType<typeof useRouter>, next: Record<string, string>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) {
    if (v && v !== "all") params.set(k, v);
  }
  const qs = params.toString();
  router.push(`/intelligence/retail/customer-credit${qs ? `?${qs}` : ""}`);
}

export function CustomerCreditStatusFilter({
  q,
  status,
  dealer = "all",
}: {
  q: string;
  status: string;
  dealer?: string;
}) {
  const router = useRouter();
  return (
    <label className="scc-field">
      <span className="visually-hidden">Credit status</span>
      <select
        className="scc-select"
        value={status}
        onChange={(e) =>
          pushCreditQuery(router, {
            q,
            status: e.target.value,
            dealer,
          })
        }
      >
        <option value="all">All Credit Statuses</option>
        <option value="VERIFIED">Verified</option>
        <option value="STALE">Stale</option>
        <option value="UNAVAILABLE">Unavailable</option>
        <option value="UNMAPPED">Unmapped</option>
      </select>
    </label>
  );
}

export function CustomerCreditDealerFilter({
  q,
  status,
  dealer,
  dealers,
}: {
  q: string;
  status: string;
  dealer: string;
  dealers: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  return (
    <label className="scc-field">
      <span className="visually-hidden">Dealer filter</span>
      <select
        className="scc-select"
        value={dealer}
        onChange={(e) =>
          pushCreditQuery(router, {
            q,
            status,
            dealer: e.target.value,
          })
        }
      >
        <option value="all">All Dealers</option>
        {dealers.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </label>
  );
}
