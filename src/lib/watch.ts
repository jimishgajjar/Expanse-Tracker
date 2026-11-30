import { differenceInCalendarDays, parseISO } from "date-fns";
import { merchantKey } from "./import-category-suggest";

export type WatchEntry = { id: string; type: "income" | "expense"; note: string; amount: number; date: string; accountId: string | null };
export type PriceRise = { key: string; note: string; before: number; now: number; date: string; accountId: string | null };
export type Unusual =
  | { kind: "duplicate"; id: string; otherId: string; note: string; amount: number; date: string }
  | { kind: "first-time"; id: string; note: string; amount: number; date: string; typical: number }
  | { kind: "spike"; id: string; note: string; amount: number; date: string; typical: number };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};
const days = (a: string, b: string) => Math.abs(differenceInCalendarDays(parseISO(a), parseISO(b)));

function bySeller(entries: WatchEntry[]) {
  const groups = new Map<string, WatchEntry[]>();
  for (const e of entries) {
    const k = merchantKey(e.note);
    if (e.type !== "expense" || !k) continue;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const list of groups.values()) list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return groups;
}

/**
 * Regular payments that now cost more: the newest charge is at least 5% (and 1 unit) above
 * the typical earlier charge, seen at least three times, most recently in the last 60 days.
 */
export function findPriceRises(entries: WatchEntry[], today: string): PriceRise[] {
  const out: PriceRise[] = [];
  for (const [key, list] of bySeller(entries)) {
    if (list.length < 3) continue;
    const last = list[list.length - 1];
    if (days(today, last.date) > 60) continue;
    const before = median(list.slice(0, -1).map((e) => e.amount));
    // Shopping varies too much to call a price change; require earlier charges to be steady.
    const earlier = list.slice(0, -1).map((e) => e.amount);
    if (Math.max(...earlier) > Math.min(...earlier) * 1.1) continue;
    if (last.amount >= before * 1.05 && last.amount - before >= 1) out.push({ key, note: last.note.trim(), before, now: last.amount, date: last.date, accountId: last.accountId });
  }
  return out.sort((a, b) => (b.now - b.before) - (a.now - a.before));
}

/**
 * Recent spending worth a second look: the same one-off charge twice within a day, a large first
 * purchase from somewhere new, or a bill far above its usual amount. Looks at the last 45 days.
 */
export function findUnusual(entries: WatchEntry[], today: string): Unusual[] {
  const recent = (e: WatchEntry) => days(today, e.date) <= 45;
  const expenses = entries.filter((e) => e.type === "expense");
  const typicalSpend = median(expenses.map((e) => e.amount));
  const out: Unusual[] = [];
  const flagged = new Set<string>();
  for (const list of bySeller(entries).values()) {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      // A repeat purchase (the daily coffee) is normal; only a one-off amount seen twice is suspicious.
      const sameAmount = list.filter((x) => x.amount === b.amount).length;
      if (recent(b) && a.amount === b.amount && a.accountId === b.accountId && days(a.date, b.date) <= 1 && sameAmount === 2 && !flagged.has(b.id)) {
        out.push({ kind: "duplicate", id: b.id, otherId: a.id, note: b.note.trim(), amount: b.amount, date: b.date });
        flagged.add(b.id);
      }
    }
    const last = list[list.length - 1];
    if (!recent(last) || flagged.has(last.id)) continue;
    if (list.length === 1 && last.amount >= Math.max(150, typicalSpend * 3)) {
      out.push({ kind: "first-time", id: last.id, note: last.note.trim(), amount: last.amount, date: last.date, typical: typicalSpend });
    } else if (list.length >= 4) {
      const usual = median(list.slice(0, -1).map((e) => e.amount));
      if (last.amount >= usual * 2 && last.amount - usual >= 50) out.push({ kind: "spike", id: last.id, note: last.note.trim(), amount: last.amount, date: last.date, typical: usual });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}
