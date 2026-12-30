import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { findPastPayments } from "@/lib/actions";
import { emiPayment, emiPlan } from "@/lib/emi";

export const dynamic = "force-dynamic";

/** Works out an instalment plan while it is typed on the phone. Saves nothing. */
export async function POST(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Nothing to work out." }, { status: 400 });
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const frequency = String(b.frequency), nextDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.nextDate)) ? String(b.nextDate) : null;
  const principal = num(b.principal), rate = num(b.interestRate), count = num(b.maxOccurrences);
  const payment = principal !== null && rate !== null && count !== null ? emiPayment(principal, rate, count, frequency) : null;
  const amount = num(b.amount) ?? payment;
  const plan = nextDate && amount && count && Number.isInteger(count)
    ? emiPlan({ amount, frequency, nextDate, dueDay: num(b.dueDay), maxOccurrences: count, occurrenceCount: num(b.occurrenceCount) ?? 0, principal, interestRate: rate }) : null;
  const found = nextDate && amount && b.accountId ? await findPastPayments({ accountId: b.accountId, amount, note: b.note, before: nextDate }).catch(() => null) : null;
  return NextResponse.json({ payment, plan, found });
}
