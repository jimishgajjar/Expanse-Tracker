import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { categoryLimits } from "@/lib/category-limits";

export const dynamic = "force-dynamic";

/** How much of a category's monthly limit is used, for the month of the entry's date. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const [limit] = await categoryLimits({ categoryIds: [q.get("category")], date: q.get("date"), exclude: q.get("exclude") ?? undefined });
  return NextResponse.json({ limit: limit ?? null });
}
