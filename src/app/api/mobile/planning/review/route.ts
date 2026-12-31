import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { loadMoneyDate, saveMoneyDate } from "@/lib/money-date";
import { monthlyLetter } from "@/lib/capture-actions";
import { trackerToday } from "@/lib/queries";

export const dynamic = "force-dynamic";

const isMonth = (m: unknown, today: string): m is string => typeof m === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m) && m <= today.slice(0, 7);
const wrongMonth = () => NextResponse.json({ error: "Choose this month or an earlier one." }, { status: 400 });

/** The household's monthly review: the same page as on the website. */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const today = await trackerToday(), month = new URL(req.url).searchParams.get("month") || today.slice(0, 7);
  if (!isMonth(month, today)) return wrongMonth();
  const review = await loadMoneyDate(month);
  return review ? NextResponse.json({ review }) : NextResponse.json({ error: "Reopen your tracker." }, { status: 400 });
}

/** Saves the notes and what was agreed. */
export async function POST(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!isMonth(b?.month, await trackerToday())) return wrongMonth();
  const res = await saveMoneyDate(b);
  return res.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: res.error }, { status: 400 });
}

/** Writes the month as a short letter, on request. */
export async function PUT(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!isMonth(b?.month, await trackerToday())) return wrongMonth();
  const res = await monthlyLetter(b!.month as string);
  return res.ok ? NextResponse.json({ text: res.text, byAi: res.byAi }) : NextResponse.json({ error: res.error }, { status: 400 });
}
