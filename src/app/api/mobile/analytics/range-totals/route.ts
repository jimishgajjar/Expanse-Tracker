import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getRangeTotals, trackerToday } from "@/lib/queries";
import { comparePeriod, getRange, RANGE_TYPES, shiftAnchor, type RangeType } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * Income/expense totals for the period before the one on screen (`date` is a day in it). While the
 * one on screen is still running, only the same days count, and `soFar` is its own total up to today.
 */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const rangeParam = url.searchParams.get("range") ?? "month";
  const range: RangeType = (RANGE_TYPES as readonly string[]).includes(rangeParam) ? (rangeParam as RangeType) : "month";
  const today = await trackerToday();
  const anchor = url.searchParams.get("date") || today;
  const shown = shiftAnchor(range, anchor, 1);
  const period = comparePeriod(range, shown, today);
  const { start, end } = period ?? getRange(range, anchor);
  const [totals, soFar] = await Promise.all([
    getRangeTotals(start, end),
    period?.partial ? getRangeTotals(getRange(range, shown).start, period.currentEnd) : null,
  ]);
  return NextResponse.json({ totals, soFar, label: period?.label ?? null });
}
