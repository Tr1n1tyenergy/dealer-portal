import { HoldClient } from "./hold-client";

export default async function HoldPage({ searchParams }: { searchParams: Promise<{ ms?: string }> }) {
  const { ms } = await searchParams;
  return <HoldClient ms={Number(ms) || 0} />;
}
