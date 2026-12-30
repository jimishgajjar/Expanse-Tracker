import { differenceInCalendarDays, isLastDayOfMonth, parseISO } from "date-fns";
import { advanceRecurringDate, dueDayOf, keptDueDay } from "./recurring-date";
import { merchantKey } from "./import-category-suggest";

export type LedgerEntry = {
  type: "income" | "expense";
  note: string;
  amount: number;
  date: string;
  accountId: string | null;
  categoryId: string | null;
};
export type ExistingRule = { type: "income" | "expense"; note: string; amount: number; accountId: string | null; frequency: string };
export type RegularPayment = {
  key: string;
  type: "income" | "expense";
  note: string;
  amount: number;
  frequency: "weekly" | "monthly" | "yearly";
  accountId: string;
  categoryId: string | null;
  seen: number;
  lastDate: string;
  nextDate: string;
  /** The real due day while a shorter month moves the next date. */
  dueDay: number | null;
  /** Amounts differ by more than 5%, so it should be a reminder rather than an automatic entry. */
  varies: boolean;
};

const CADENCES = [
  { frequency: "weekly", lo: 6, hi: 8, days: 7 },
  { frequency: "monthly", lo: 26, hi: 35, days: 30 },
  { frequency: "yearly", lo: 350, hi: 380, days: 365 },
] as const;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * Entries that repeat on a steady schedule (weekly, monthly or yearly) with a similar amount,
 * still happening recently, and not already set up as a subscription or bill.
 * Monthly and weekly need three sightings; yearly needs two.
 */
export function findRegularPayments(entries: LedgerEntry[], existing: ExistingRule[], today: string): RegularPayment[] {
  const groups = new Map<string, LedgerEntry[]>();
  for (const e of entries) {
    const k = merchantKey(e.note);
    if (!k || !e.accountId) continue;
    const key = `${e.type}|${k}|${e.accountId}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const now = parseISO(today);
  const out: RegularPayment[] = [];
  for (const [key, list] of groups) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    // Two entries on the same day are one payment split in two, not a schedule.
    const days = sorted.filter((e, i) => i === 0 || e.date !== sorted[i - 1].date);
    if (days.length < 2) continue;
    const gaps = days.slice(1).map((e, i) => differenceInCalendarDays(parseISO(e.date), parseISO(days[i].date)));
    const typical = median(gaps);
    const cadence = CADENCES.find((c) => typical >= c.lo && typical <= c.hi);
    if (!cadence) continue;
    if (days.length < (cadence.frequency === "yearly" ? 2 : 3)) continue;
    const steady = gaps.filter((g) => g >= cadence.lo && g <= cadence.hi).length / gaps.length;
    if (steady < 0.75) continue;
    const amounts = days.map((e) => e.amount);
    const lo = Math.min(...amounts), hi = Math.max(...amounts);
    if (lo <= 0 || hi / lo > 1.5) continue;
    const last = days[days.length - 1];
    if (differenceInCalendarDays(now, parseISO(last.date)) > cadence.days * 1.5) continue;
    const [type, mk] = key.split("|");
    const known = existing.some((r) => r.type === type && (
      merchantKey(r.note) === mk ||
      (r.accountId === last.accountId && r.frequency === cadence.frequency && Math.abs(r.amount - last.amount) <= last.amount * 0.1)
    ));
    if (known) continue;
    // Seen on 31 January and 28 February, it belongs to the 31st.
    const dueDay = isLastDayOfMonth(parseISO(last.date)) ? Math.max(...days.map((e) => dueDayOf(e.date))) : dueDayOf(last.date);
    let next = advanceRecurringDate(last.date, cadence.frequency, dueDay);
    while (next < today) next = advanceRecurringDate(next, cadence.frequency, dueDay);
    const cats = new Map<string | null, number>();
    for (const e of days) cats.set(e.categoryId, (cats.get(e.categoryId) ?? 0) + 1);
    const categoryId = [...cats].sort((a, b) => b[1] - a[1])[0][0];
    out.push({
      key, type: last.type, note: last.note.trim(), amount: last.amount, frequency: cadence.frequency,
      accountId: last.accountId!, categoryId, seen: days.length, lastDate: last.date,
      nextDate: next, dueDay: keptDueDay(next, cadence.frequency, dueDay), varies: hi / lo > 1.05,
    });
  }
  return out.sort((a, b) => b.seen - a.seen || b.amount - a.amount).slice(0, 8);
}
