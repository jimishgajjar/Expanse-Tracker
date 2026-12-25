import { getDb } from "@/lib/db";
import { dailyJobState } from "@/lib/problem-alerts";

export const dynamic = "force-dynamic";

/** Asked once a day from outside, so a daily job that never ran is noticed. Says nothing else about the site. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const dailyJob = await dailyJobState(await getDb());
    return Response.json({ dailyJob }, { status: dailyJob === "late" ? 503 : 200, headers });
  } catch {
    return Response.json({ dailyJob: "unknown" }, { status: 503, headers });
  }
}
