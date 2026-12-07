export const dynamic = "force-dynamic";

/** Server work that takes exactly `ms` before the page can render. */
export default async function SlowPage({ params }: { params: Promise<{ ms: string }> }) {
  const { ms } = await params;
  const delay = Math.min(Math.max(Number(ms) || 0, 0), 120_000);
  await new Promise((resolve) => setTimeout(resolve, delay));
  return (
    <section>
      <h1 data-nav-ready={`slow-${delay}`}>Rendered after {delay} ms of server work</h1>
    </section>
  );
}
