import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { loadBalanceForecast, setForecastScenario } from "@/lib/monthly-planning-actions";
import { forecastView } from "@/lib/planning-view";

export const dynamic = "force-dynamic";

/** The website's balance forecast for the next 30, 60 or 90 days. */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams, workspace = await getActiveWorkspaceId();
  const horizon = q.get("days") ?? "30";
  if (!workspace || !["30", "60", "90"].includes(horizon)) return NextResponse.json({ error: "Choose 30, 60 or 90 days." }, { status: 400 });
  const res = await loadBalanceForecast(workspace, { account: q.get("account") || null, horizon, scenario: "base", includeExpectedPay: false });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ forecast: forecastView(res.value) });
}

/** Saves what is usually spent a day from an account, and what to keep in it. */
export async function POST(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspace = await getActiveWorkspaceId(), b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!workspace || !b) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const res = await setForecastScenario(workspace, { account: b.account, scenario: "base", daily: String(b.daily ?? ""), buffer: String(b.buffer ?? ""), version: b.version });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
