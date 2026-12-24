"use client";

import { useMemo } from "react";
import { ArrowDownLeft, ArrowUpRight, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { useFormat } from "./settings-provider";
import { cn } from "@/lib/utils";
import { SafeToSpendLine } from "./safe-to-spend";
import type { AccountDTO, Comparison, RecurringDTO } from "@/lib/queries";

type Entry = { type: string; amount: number; date: string };
const BINS = 24;
const day = (iso: string) => Date.parse(iso.slice(0, 10) + "T00:00:00Z");

/** Split the period into equal slices and total income and spending in each. */
function series(entries: Entry[], start?: string, end?: string) {
  const dated = entries.filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e.date));
  if (!dated.length) return null;
  const times = dated.map((e) => day(e.date));
  const valid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? day(s) : NaN);
  let from = valid(start), to = valid(end);
  if (!Number.isFinite(from) || from < Date.UTC(1990, 0, 1)) from = Math.min(...times);
  // Stop the line at today (or the last entry) so a running period has no flat tail.
  const lastEntry = Math.max(...times) + 86400000;
  to = Number.isFinite(to) ? Math.min(to, Math.max(Date.now() + 86400000, lastEntry)) : lastEntry;
  const span = Math.max(to - from, 86400000);
  const income = Array<number>(BINS).fill(0), expense = Array<number>(BINS).fill(0);
  for (const e of dated) {
    const i = Math.min(BINS - 1, Math.max(0, Math.floor(((day(e.date) - from) / span) * BINS)));
    (e.type === "income" ? income : expense)[i] += e.amount;
  }
  let running = 0;
  const cumulative = income.map((v, i) => (running += v - expense[i]));
  return { income, expense, cumulative };
}

/** A smooth line on the deep green, ending in a dot at the latest value. */
export function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const range = max - min || 1;
  const at = values.map((v, i) => [(i / (values.length - 1)) * 100, 30 - ((v - min) / range) * 28] as const);
  const line = at.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = at[i - 1], mid = (px + x) / 2;
    return `C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  }).join("");
  const last = at[at.length - 1];
  return (
    <div className="relative mr-1.5 h-16 text-lime" aria-hidden>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <path d={`${line}V32H0Z`} fill="currentColor" fillOpacity="0.09" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime ring-4 ring-lime/25" style={{ left: "100%", top: `${(last[1] / 32) * 100}%` }} />
    </div>
  );
}

export function SummaryCards({
  totalBalance,
  income,
  expense,
  net,
  rangeLabel,
  accountsCount,
  comparison,
  decisionView = false,
  transactions = [],
  rangeStart,
  rangeEnd,
  accounts = [],
  recurring = [],
}: {
  accounts?: AccountDTO[];
  recurring?: RecurringDTO[];
  totalBalance: number;
  income: number;
  expense: number;
  net: number;
  rangeLabel: string;
  accountsCount: number;
  decisionView?: boolean;
  comparison?: Comparison | null;
  transactions?: Entry[];
  rangeStart?: string;
  rangeEnd?: string;
}) {
  const { money, balanceMoney } = useFormat();
  const data = useMemo(() => series(transactions, rangeStart, rangeEnd), [transactions, rangeStart, rangeEnd]);

  const delta = (current: number, previous?: number) =>
    previous ? Math.round(((current - previous) / Math.abs(previous)) * 100) : null;
  const incomeDelta = delta(comparison?.income ?? income, comparison?.prevIncome);
  const expenseDelta = delta(comparison?.expense ?? expense, comparison?.prevExpense);
  const retained = income > 0 ? Math.round((net / income) * 100) : null;

  const tiles = [
    { label: "Income", value: money(income), icon: ArrowDownLeft, chip: "bg-positive/10 text-positive", change: incomeDelta, good: (d: number) => d >= 0 },
    { label: "Spent", value: money(expense), icon: ArrowUpRight, chip: "bg-negative/10 text-negative", change: expenseDelta, good: (d: number) => d <= 0 },
    { label: net < 0 ? "Overspent" : "Kept", value: money(Math.abs(net)), icon: PiggyBank, chip: net < 0 ? "bg-negative/10 text-negative" : "bg-brand/15 text-mint-foreground",
      change: null, good: () => true, share: retained },
  ];

  return (
    <section aria-label={decisionView ? "Current position" : "Financial summary"} className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      {/* The one committed moment on this screen: the household's position. */}
      <div className="flex min-w-0 flex-col justify-between rounded-3xl bg-brand-deep p-5 text-brand-deep-foreground sm:p-7">
        <div>
          <p className="text-sm font-medium opacity-80">{decisionView ? "Current position" : "Total balance"}</p>
          <h2 key={totalBalance} className="settle display-figure mt-1.5 break-words text-[clamp(2.35rem,4.4vw,3.75rem)]">{balanceMoney(totalBalance)}</h2>
          <p className="mt-2 text-sm opacity-75">Across {accountsCount} {accountsCount === 1 ? "account" : "accounts"}</p>
        </div>
        <div className="mt-4">
          {data && <figure><Sparkline values={data.cumulative} /><figcaption className="mt-2 text-xs opacity-75">Money in and out, {rangeLabel}</figcaption></figure>}
          <SafeToSpendLine accounts={accounts} recurring={recurring} />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 sm:gap-4 xl:grid-cols-1">
        {tiles.map(({ label, value, icon: TileIcon, chip, change, good, share }) => (
          <div key={label} className={cn("dashboard-panel flex min-w-0 flex-col p-3 sm:justify-center sm:p-5", share !== undefined && net >= 0 && "border-transparent! bg-mint! text-mint-foreground")}>
            <dt className="flex items-center justify-between gap-2 text-xs font-medium sm:text-sm">
              <span className={cn(share === undefined || net < 0 ? "text-muted-foreground" : "opacity-85")}>{label}</span>
              <span className={cn("hidden size-8 place-items-center rounded-[10px] sm:grid", chip)}><TileIcon className="size-4" aria-hidden /></span>
            </dt>
            <dd key={value} className={cn("settle amount mt-1 break-words text-[clamp(0.8125rem,3.6vw,1.625rem)] leading-tight font-semibold tracking-tight sm:text-[1.625rem]", net < 0 && share !== undefined && "text-negative")}>{value}</dd>
            {share !== undefined ? (
              <dd className="mt-1 text-xs opacity-85">{share === null ? "No income yet" : net < 0 ? "more than you earned" : `${share}% of income`}</dd>
            ) : (
              <dd className="mt-1 text-xs text-muted-foreground">
                {change === null ? <span className="hidden sm:inline">Nothing to compare yet</span> : change === 0 ? <>Same as {comparison?.label}</> : <>
                  <span className={cn("inline-flex items-center gap-1 font-medium", good(change) ? "text-positive" : "text-negative")}>
                    {change >= 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
                    {Math.abs(change)}%<span className="sr-only">{change >= 0 ? " more" : " less"} than {comparison?.label}</span>
                    <span aria-hidden className="hidden font-normal text-muted-foreground sm:inline">{change >= 0 ? "more" : "less"} than {comparison?.label}</span>
                  </span>
                  <span aria-hidden className="block sm:hidden">vs {comparison?.label}</span>
                </>}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}
