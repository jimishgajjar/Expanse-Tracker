/** What the phone app's Planning screen receives. No imports, so the phone can share these types. */
export type ForecastView = {
  start: string; end: string;
  opening: number; closing: number;
  /** The lowest the balance gets, and the same for bank and cash accounts only (null without any). */
  lowest: { amount: number; date: string }; lowestCash: { amount: number; date: string } | null;
  /** The balance at the end of every day from start to end, for the line. */
  series: number[];
  /** Bills, income and transfers. Everyday spending is not a dated entry, so only its total is given. */
  everydayTotal: number;
  days: { date: string; balance: number; events: { key: string; label: string; detail: string; amount: number }[] }[];
  /** What could still be spent, once everyday spending is set for every bank and cash account. */
  spare: { amount: number; reserved: number; buffer: number } | null;
  everyday: { id: string; name: string; set: boolean; daily: number; buffer: number; version: number }[];
  /** False when nothing in the period brings money in, so the line can only go down. */
  hasIncome: boolean;
  missing: { label: string; account: string; around: string }[];
  notes: string[];
};

export type MonthPlan = {
  month: string; isCurrent: boolean;
  limits: { id: string; name: string; icon: string; color: string; limit: number; spent: number }[];
  limit: number; spent: number; left: number;
  /** Only while the month is running: days left including today, and what that allows a day. */
  daysLeft: number | null; perDay: number | null;
  /** Spending in categories without a limit. */
  other: number;
  /** Monthly allocations made on the website, with what was carried or moved. */
  allocations: { id: string; name: string; amount: number; carried: number; moved: number; spent: number; left: number }[];
};

export type MoneyDate = {
  month: string;
  income: number; expense: number; prevIncome: number; prevExpense: number;
  /** While the month is running: its totals up to today, and the same days last month that prev* and movers cover. */
  soFar?: { income: number; expense: number; label: string };
  movers: { name: string; now: number; before: number }[];
  overBudget: { name: string; spent: number; budget: number }[];
  uncategorised: number;
  notes: string;
  agreed: string[];
  lastAgreed: string[];
  updatedBy: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  saved: boolean;
};
