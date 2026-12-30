// Works out whether savings goals will be reached in time, from regular pay and planned spending.
// Pure, so the website, the phone app and the tests all get the same answer.
const DAY = 86_400_000, MONTH_DAYS = 365.25 / 12;
const at = (day: string) => Date.parse(day + "T00:00:00Z");
const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY);
const cents = (n: number) => Math.round(n * 100) / 100;
const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export type PayRow = { id: string; account: string; accountName: string; category: string; date: string; amount: number };
export type Pay = { account: string; accountName: string; amount: number; everyDays: number; perMonth: number; last: { id: string; date: string; amount: number } };
export type GoalInput = { id: string; name: string; target: number; saved: number; deadline: string | null };
export type GoalPace = { goal: string; gap: number; monthly: number | null; status: "done" | "late" | "undated" | "unknown" | "on" | "short"; short: number };
export type PaydayStep = { pay: string; account: string; accountName: string; date: string; received: number; goal: string; goalName: string; suggested: number; free: number };

/** Every how many days money arrives, or null when it isn't regular. */
function rhythm(average: number): number | null {
  if (average >= 5 && average < 10) return 7;
  if (average >= 10 && average < 14.6) return 14;
  if (average >= 14.6 && average < 18) return MONTH_DAYS / 2;
  if (average >= 25 && average < 36) return MONTH_DAYS;
  return null;
}

/** Finds regular pay: at least three similar amounts, in the same account and category, at a steady rhythm. */
export function regularPay(rows: PayRow[], today: string): Pay[] {
  const groups = new Map<string, PayRow[]>();
  for (const r of rows) if (r.date <= today && r.amount > 0) {
    const key = r.account + "\n" + r.category;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const found: Pay[] = [];
  for (const list of groups.values()) {
    const usual = median(list.map((r) => r.amount));
    const similar = list.filter((r) => Math.abs(r.amount - usual) <= usual * 0.35).sort((a, b) => a.date.localeCompare(b.date));
    if (similar.length < 3 || similar.length < list.length * 0.7) continue;
    const last = similar[similar.length - 1];
    const every = rhythm(daysBetween(similar[0].date, last.date) / (similar.length - 1));
    // Pay that stopped arriving is no longer something to plan with.
    if (!every || daysBetween(last.date, today) > every * 2 + 3) continue;
    found.push({ account: last.account, accountName: last.accountName, amount: cents(usual), everyDays: every,
      perMonth: cents((usual * MONTH_DAYS) / every), last: { id: last.id, date: last.date, amount: last.amount } });
  }
  return found;
}

/** `spare` is what is left of a month's pay after spending, or null when there isn't enough to go on. Earlier goals are served first. */
export function goalPaces(goals: GoalInput[], today: string, spare: number | null): GoalPace[] {
  let left = spare === null ? null : Math.max(0, spare);
  const paces = new Map<string, GoalPace>();
  for (const g of byDeadline(goals)) {
    const gap = Math.max(0, cents(g.target - g.saved));
    const row: GoalPace = { goal: g.id, gap, monthly: null, status: "undated", short: 0 };
    if (!gap) row.status = "done";
    else if (g.deadline && g.deadline <= today) row.status = "late";
    else if (g.deadline) {
      row.monthly = cents(gap / Math.max(1, daysBetween(today, g.deadline) / MONTH_DAYS));
      if (left === null) row.status = "unknown";
      else {
        row.short = Math.max(0, cents(row.monthly - left));
        row.status = row.short >= 1 ? "short" : "on";
        if (row.status === "on") row.short = 0;
        left = Math.max(0, left - row.monthly);
      }
    }
    paces.set(g.id, row);
  }
  return goals.map((g) => paces.get(g.id)!);
}
const byDeadline = (goals: GoalInput[]) => [...goals].sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || a.name.localeCompare(b.name));

/** How recently pay must have arrived for the app to ask about it. */
export const PAYDAY_WINDOW = 10;

/**
 * Pay that arrived lately with nothing set aside from that account since. The amount is this pay's
 * fair share of what the nearest dated goal still needs, never more than the pay or what the account has free.
 */
export function paydaySteps(pays: Pay[], goals: GoalInput[], today: string, accounts: { id: string; free: number; lastSetAside: string | null }[]): PaydayStep[] {
  const goal = byDeadline(goals).find((g) => g.deadline && g.deadline > today && g.target - g.saved > 0);
  if (!goal) return [];
  const waiting = pays.filter((p) => {
    const a = accounts.find((x) => x.id === p.account);
    return a && daysBetween(p.last.date, today) <= PAYDAY_WINDOW && !(a.lastSetAside && a.lastSetAside >= p.last.date);
  });
  const coming = pays.reduce((sum, p) => {
    const from = Math.max(at(p.last.date), at(today) - p.everyDays * DAY);
    return sum + Math.max(0, Math.floor((at(goal.deadline!) - from) / (p.everyDays * DAY))) * p.amount;
  }, 0) + waiting.reduce((sum, p) => sum + p.last.amount, 0);
  const gap = cents(goal.target - goal.saved);
  const free = new Map(accounts.map((a) => [a.id, a.free]));
  const steps: PaydayStep[] = [];
  for (const p of waiting) {
    const room = free.get(p.account) ?? 0;
    const suggested = cents(Math.min(Math.ceil((gap * p.last.amount) / coming), p.last.amount, gap, room));
    if (suggested < 1) continue;
    free.set(p.account, room - suggested);
    steps.push({ pay: p.last.id, account: p.account, accountName: p.accountName, date: p.last.date, received: p.last.amount, goal: goal.id, goalName: goal.name, suggested, free: cents(room) });
  }
  return steps;
}
