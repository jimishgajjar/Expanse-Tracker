import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getGoals } from "@/lib/queries";
import { createGoal } from "@/lib/actions";
import { loadGoalPlan } from "@/lib/monthly-planning-actions";
import { getActiveWorkspaceId } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // The plan is null where money can't be set aside from an account; the app then offers the simple form.
  const workspace = await getActiveWorkspaceId();
  const [goals, plan] = await Promise.all([getGoals(), workspace ? loadGoalPlan(workspace) : null]);
  return NextResponse.json({ goals, plan: plan?.ok ? plan.value : null });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const res = await createGoal(await req.json().catch(() => null));
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Couldn't create." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
