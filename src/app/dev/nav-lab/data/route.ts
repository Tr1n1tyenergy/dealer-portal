import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Client data for the hold case, answered after `ms`. */
export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" && process.env.TRI_NAV_LAB !== "1") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const ms = Math.min(Math.max(Number(new URL(req.url).searchParams.get("ms")) || 0, 0), 60_000);
  await new Promise((resolve) => setTimeout(resolve, ms));
  return NextResponse.json({ ms });
}
