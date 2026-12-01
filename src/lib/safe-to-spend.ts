import { addDays, addMonths, addYears, differenceInCalendarDays, endOfMonth, format, parseISO } from "date-fns";
import { isActive } from "./commitments";
import type { AccountDTO, RecurringDTO } from "./queries";

/** Accounts that hold money you spend day to day. Savings, investments and cards are left out. */
export const EVERYDAY_TYPES = new Set(["bank", "cash", "wallet"]);

export type SafeToSpend = {
  payday: string;
  /** Where the date came from: a recurring income, or the end of the month when there is none. */
  basis: "income" | "month-end";
  days: number;
  available: number;
  bills: number;
  /** Owed on credit cards: already spent, just not paid yet. */
  cards: number;
  billCount: number;
  safe: number;
  perDay: number;
};

const step = (d: Date, frequency: string) => (frequency === "weekly" ? addDays(d, 7) : frequency === "yearly" ? addYears(d, 1) : addMonths(d, 1));

/**
 * What is left to spend before the next payday: everyday balances minus what is owed
 * on credit cards and the scheduled bills that fall due before then. `extraMonthly` lets the what-if planner add a new commitment.
 */
export function safeToSpend(accounts: AccountDTO[], rules: RecurringDTO[], today: string, extraMonthly = 0): SafeToSpend {
  const now = parseISO(today);
  const active = rules.filter((r) => isActive(r, today));
  const incomes = active.filter((r) => r.type === "income").map((r) => r.nextDate).filter((d) => d >= today).sort();
  const payday = incomes[0] ?? format(endOfMonth(now), "yyyy-MM-dd");
  const basis = incomes[0] ? "income" : "month-end";
  const available = accounts.filter((a) => !a.archived && EVERYDAY_TYPES.has(a.type)).reduce((s, a) => s + a.balance, 0);
  const cards = accounts.filter((a) => !a.archived && a.type === "card").reduce((s, a) => s + Math.max(0, -a.balance), 0);
  let bills = 0, billCount = 0;
  for (const r of active.filter((x) => x.type === "expense")) {
    let due = parseISO(r.nextDate);
    let n = r.occurrenceCount;
    while (format(due, "yyyy-MM-dd") < payday) {
      if (r.endDate && format(due, "yyyy-MM-dd") > r.endDate) break;
      if (r.maxOccurrences != null && n >= r.maxOccurrences) break;
      if (format(due, "yyyy-MM-dd") >= today) { bills += r.amount; billCount += 1; }
      due = step(due, r.frequency);
      n += 1;
    }
  }
  const days = Math.max(1, differenceInCalendarDays(parseISO(payday), now));
  bills += extraMonthly * (days / 30);
  const safe = available - bills - cards;
  return { payday, basis, days, available, bills, cards, billCount, safe, perDay: safe / days };
}
