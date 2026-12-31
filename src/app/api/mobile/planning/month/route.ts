import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { loadMonth } from "@/lib/monthly-planning-actions";
import { getBudgetProgress, getCategories, getSpendingWithoutLimit, trackerToday } from "@/lib/queries";
import { monthPlan } from "@/lib/planning-view";

export const dynamic = "force-dynamic";

/** One month's category limits, and the website's monthly allocations when there are any. */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const today = await trackerToday(), month = new URL(req.url).searchParams.get("month") || today.slice(0, 7);
  const workspace = await getActiveWorkspaceId();
  if (!workspace || !/^20\d\d-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) return NextResponse.json({ error: "Choose this month or an earlier one." }, { status: 400 });
  // Trackers without the monthly planner simply have no allocations.
  const [budgets, other, book, categories] = await Promise.all([getBudgetProgress(month), getSpendingWithoutLimit(month), loadMonth(workspace, month), getCategories()]);
  const name = new Map(categories.map((c) => [c.id, c.name]));
  const allocations = !book.ok ? [] : book.value.periods.map((p) => ({
    id: p.category, name: name.get(p.category) ?? "Category", amount: Number(p.base), carried: Number(p.carry), moved: Number(p.moved), spent: Number(p.spent), left: Number(p.remaining),
  }));
  return NextResponse.json({ plan: monthPlan(month, today, budgets, other, allocations) });
}
