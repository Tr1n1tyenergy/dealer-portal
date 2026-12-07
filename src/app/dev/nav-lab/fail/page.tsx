export const dynamic = "force-dynamic";

export default async function FailPage(): Promise<React.ReactNode> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  throw new Error("Nav lab: deliberate render failure");
}
