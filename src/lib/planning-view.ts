import { differenceInCalendarDays, parseISO } from "date-fns";
import type { forecastBalances } from "./balance-forecast";
import { getRange } from "./dates";
import type { ForecastView, MonthPlan } from "./planning-contract";
import type { BudgetProgressDTO } from "./queries";

type Forecast = Awaited<ReturnType<typeof forecastBalances>>;
const cents = (n: number) => Math.round(n * 100) / 100;

/** The website's forecast, cut down to what a phone screen shows. Every figure is the forecast's own. */
export function forecastView(f: Forecast): ForecastView | null {
  const p = f.projection;
  if (!p || !f.end) return null;
  const daily = Number(f.daily), length = differenceInCalendarDays(parseISO(f.end), parseISO(f.start));
  // Quiet stretches are closed only once by the forecast; spread their everyday spending over the days.
  const closed = new Map(p.days.map((d) => [differenceInCalendarDays(parseISO(d.date), parseISO(f.start)), Number(d.balance)]));
  const series: number[] = [];
  for (let day = 0; day <= length; day++) series.push(closed.get(day) ?? (day ? cents(series[day - 1] - daily) : Number(f.opening)));
  const estimate = (e: { source: string }) => e.source === "Spending estimate";
  return {
    start: f.start, end: f.end, opening: Number(f.opening), closing: Number(p.closing),
    lowest: { amount: Number(p.lowest), date: p.lowDate },
    lowestCash: f.assumptions.length ? { amount: Number(p.lowestCash), date: p.cashLowDate } : null,
    series,
    everydayTotal: cents(p.days.reduce((sum, d) => d.events.filter(estimate).reduce((n, e) => n - Number(e.change), sum), 0)),
    days: p.days.map((d) => ({ date: d.date, balance: Number(d.balance), events: d.events.filter((e) => !estimate(e)).map((e) => ({ key: e.key, label: e.label, detail: e.detail, amount: Number(e.change) })) })),
    spare: p.spendable === null ? null : { amount: Number(p.spendable), reserved: Number(f.reserved), buffer: Number(f.buffer) },
    everyday: f.assumptions.map((a) => ({ id: a.id, name: a.name, set: a.configured, daily: Number(a.daily), buffer: Number(a.buffer), version: a.version })),
    hasIncome: p.days.some((d) => d.events.some((e) => Number(e.change) > 0)),
    missing: f.coverage.bills.map((b) => ({ label: b.label, account: b.accountName, around: b.expected })),
    notes: f.warnings,
  };
}

/** Category limits for one month: what is spent, what is left and what that allows a day. */
export function monthPlan(month: string, today: string, budgets: BudgetProgressDTO[], other: number, allocations: MonthPlan["allocations"]): MonthPlan {
  const limit = cents(budgets.reduce((n, b) => n + b.budget, 0)), spent = cents(budgets.reduce((n, b) => n + b.spent, 0));
  const left = cents(limit - spent), isCurrent = month === today.slice(0, 7);
  const daysLeft = isCurrent ? differenceInCalendarDays(parseISO(getRange("month", today).end), parseISO(today)) : null;
  return {
    month, isCurrent, limit, spent, left, daysLeft, perDay: daysLeft && left > 0 ? cents(left / daysLeft) : null, other: cents(other), allocations,
    limits: budgets.map((b) => ({ id: b.categoryId, name: b.name, icon: b.icon, color: b.color, limit: b.budget, spent: b.spent })),
  };
}
