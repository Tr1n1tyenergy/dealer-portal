import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Local-only harness for the view loader: real server delays, holds, failures and redirects. */
const CASES: Array<[string, string]> = [
  ["slow-0", "/dev/nav-lab/slow/0"],
  ["slow-200", "/dev/nav-lab/slow/200"],
  ["slow-500", "/dev/nav-lab/slow/500"],
  ["slow-2000", "/dev/nav-lab/slow/2000"],
  ["slow-10000", "/dev/nav-lab/slow/10000"],
  ["slow-30000", "/dev/nav-lab/slow/30000"],
  ["slow-60000", "/dev/nav-lab/slow/60000"],
  ["hold-2000", "/dev/nav-lab/hold?ms=2000"],
  ["fail", "/dev/nav-lab/fail"],
  ["redirect", "/dev/nav-lab/redirect"],
  ["bounce", "/dev/nav-lab/bounce"],
  ["home", "/dev/nav-lab"],
];

export default function NavLabLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production" && process.env.TRI_NAV_LAB !== "1") notFound();
  return (
    <div style={{ minHeight: "100dvh", background: "#f7f8fb", color: "#0f1d45", fontFamily: "var(--font-sans, system-ui, sans-serif)" }}>
      <header
        className="dp-topbar"
        style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", padding: "0.75rem 1rem", background: "#fff", borderBottom: "1px solid #e3e8f2" }}
      >
        <strong style={{ marginRight: "0.75rem" }}>Nav lab</strong>
        {CASES.map(([id, href]) => (
          <Link key={id} href={href} data-testid={`nav-${id}`} prefetch={false}>
            {id}
          </Link>
        ))}
      </header>
      <main style={{ padding: "1.5rem 1rem" }}>{children}</main>
    </div>
  );
}
