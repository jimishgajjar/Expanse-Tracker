"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { addDays, addMonths, format, getDay, getDaysInMonth, parseISO } from "date-fns";
import { ArrowUpRight } from "lucide-react";
import { CategoryDonut } from "./category-donut";
import { NetWorthChart } from "./net-worth-chart";
import { useFormat } from "./settings-provider";
import { useTrackerReady } from "./tracker-boundary";
import { useRemoteData } from "./use-remote-data";
import { Button } from "./ui/button";
import { Meter } from "./insights/parts";
import { loadBalanceForecast } from "@/lib/monthly-planning-actions";
import { shortDay, todayISO, type RangeType } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AnalyticsData, CategoryDelta, DayTotal, MonthTotal } from "@/lib/analytics";
import type { NetWorthPoint, TransactionDTO } from "@/lib/queries";

function Panel({ title, note, action, children, className }: { title: string; note?: ReactNode; action?: { href: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("dashboard-panel flex min-w-0 flex-col p-4 sm:p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
        </div>
        {action && <Link href={action.href} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand hover:underline focus-visible:outline-2">{action.label}<ArrowUpRight aria-hidden className="size-3.5" /></Link>}
      </div>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </section>
  );
}
const Nothing = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-xs text-muted-foreground">{children}</p>;

/** Income and spending side by side for each of the last six months. */
function MonthsChart({ monthly, current }: { monthly: MonthTotal[]; current: string }) {
  const { money, axisMoney, signedMoney } = useFormat();
  const months = monthly.slice(-6);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = months.find((m) => m.key === (picked ?? current)) ?? months.at(-1);
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const label = (key: string, pattern: string) => format(parseISO(`${key}-01`), pattern);
  if (!shown || months.every((m) => !m.income && !m.expense)) return <Nothing>Your monthly totals will appear here.</Nothing>;
  return (
    <>
      <div className="flex gap-2">
        <div aria-hidden className="flex h-40 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums"><span>{axisMoney(max)}</span><span>{axisMoney(max / 2)}</span><span>{axisMoney(0)}</span></div>
        <div className="relative grid min-w-0 flex-1 grid-flow-col auto-cols-fr">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex h-40 flex-col justify-between"><span className="border-t border-border/60" /><span className="border-t border-border/60" /><span className="border-t border-foreground/25" /></div>
          {months.map((m) => (
            <button key={m.key} type="button" aria-pressed={shown.key === m.key} aria-label={`${label(m.key, "MMMM yyyy")}: income ${money(m.income)}, spending ${money(m.expense)}`}
              onMouseEnter={() => setPicked(m.key)} onFocus={() => setPicked(m.key)} onClick={() => setPicked(m.key)}
              className={cn("relative rounded-md pb-1 transition-colors focus-visible:outline-2", shown.key === m.key ? "bg-brand/10" : "hover:bg-muted/50")}>
              <span className="flex h-40 items-end justify-center gap-0.5 px-1">
                {([["bg-flow-in", m.income], ["bg-flow-out", m.expense]] as const).map(([tone, value]) => (
                  <span key={tone} className={cn("w-full max-w-4 rounded-t-[3px]", tone)} style={{ height: value > 0 ? `max(2px, ${(value / max) * 100}%)` : 0 }} />
                ))}
              </span>
              <span className={cn("mt-1.5 block text-xs", shown.key === m.key ? "font-medium text-foreground" : "text-muted-foreground")}>{label(m.key, "MMM")}</span>
            </button>
          ))}
        </div>
      </div>
      <p aria-live="polite" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{label(shown.key, "MMMM yyyy")}</span>
        <span><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-flow-in" />Income <span className="amount font-semibold text-foreground">{money(shown.income)}</span></span>
        <span><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-flow-out" />Spending <span className="amount font-semibold text-foreground">{money(shown.expense)}</span></span>
        <span>Left over <span className={cn("amount font-semibold", shown.net < 0 ? "text-negative" : "text-positive")}>{signedMoney(shown.net)}</span></span>
      </p>
    </>
  );
}

/** One month as a real calendar; the deeper the green, the more was spent that day. */
function SpendingCalendar({ daily, month }: { daily: DayTotal[]; month: string }) {
  const { money } = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const spent = useMemo(() => new Map(daily.map((d) => [d.date, d.expense])), [daily]);
  const today = todayISO();
  const first = parseISO(`${month}-01`);
  const days = Array.from({ length: getDaysInMonth(first) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const amounts = days.map((d) => spent.get(d) ?? 0);
  const max = Math.max(...amounts), total = amounts.reduce((a, b) => a + b, 0);
  const passed = days.filter((d) => d <= today).length;
  const quiet = days.filter((d, i) => d <= today && amounts[i] === 0).length;
  // Square root, so one very large day doesn't wash out all the ordinary ones.
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil(Math.sqrt(v / max) * 4)));
  const fill = ["", "bg-brand/15", "bg-brand/30", "bg-brand/55 text-foreground", "bg-brand text-brand-foreground"];
  const shown = picked?.startsWith(month) ? picked : null;
  return (
    <>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} aria-hidden className="pb-0.5 text-muted-foreground">{d}</span>)}
        {days.map((d, i) => (
          <button key={d} type="button" disabled={d > today} aria-label={`${format(parseISO(d), "d MMMM")}: ${amounts[i] > 0 ? money(amounts[i]) : "no spending"}`}
            style={i === 0 ? { gridColumnStart: ((getDay(first) + 6) % 7) + 1 } : undefined}
            onMouseEnter={() => setPicked(d)} onFocus={() => setPicked(d)} onClick={() => setPicked(d)}
            className={cn("h-9 rounded tabular-nums sm:h-7 focus-visible:outline-2", d > today ? "text-muted-foreground/70" : level(amounts[i]) ? fill[level(amounts[i])] : "bg-muted text-muted-foreground", d === today && "ring-1 ring-brand", shown === d && "outline-2 outline-foreground/60")}>
            {i + 1}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 border-t border-border/60 pt-3 text-xs text-muted-foreground">
        {shown
          ? <><span className="font-medium text-foreground">{format(parseISO(shown), "EEEE d MMMM")}</span> · <span className="amount font-semibold text-foreground">{(spent.get(shown) ?? 0) > 0 ? money(spent.get(shown)!) : "no spending"}</span></>
          : passed > 0
            ? <><span className="amount font-semibold text-foreground">{money(total / passed)}</span> a day on average · {quiet} {quiet === 1 ? "day" : "days"} without spending</>
            : "This month hasn’t started yet."}
      </p>
    </>
  );
}

function WhatChanged({ deltas, hasPrevious }: { deltas: CategoryDelta[]; hasPrevious: boolean }) {
  const { money } = useFormat();
  const rows = deltas.filter((d) => d.kind === "expense").map((d) => ({ ...d, change: d.soFar - d.previous }))
    .filter((d) => Math.abs(d.change) >= 0.01).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 5);
  if (!hasPrevious) return <Nothing>Pick a day, week, month or year to compare it with the one before.</Nothing>;
  if (!deltas.some((d) => d.kind === "expense" && d.previous > 0)) return <Nothing>There’s no spending in the period before to compare with yet.</Nothing>;
  if (!rows.length) return <Nothing>No change in spending between the two periods.</Nothing>;
  const max = Math.max(...rows.map((r) => Math.abs(r.change)));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const more = r.change > 0;
        const row = <>
          <span className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate text-foreground group-hover:underline">{r.name}</span>
            <span className={cn("amount shrink-0 font-semibold", more ? "text-negative" : "text-positive")}>{money(Math.abs(r.change))} {more ? "more" : "less"}</span>
          </span>
          {/* Less than before runs left from the middle, more runs right. */}
          <span aria-hidden className="grid h-1.5 grid-cols-2 rounded-full bg-muted">
            <span className="flex justify-end border-r border-foreground/30">{!more && <span className="h-full rounded-l-full bg-flow-in" style={{ width: `${(-r.change / max) * 100}%` }} />}</span>
            <span>{more && <span className="block h-full rounded-r-full bg-flow-out" style={{ width: `${(r.change / max) * 100}%` }} />}</span>
          </span>
        </>;
        return <li key={r.categoryId ?? "none"}>{r.categoryId ? <Link href={`/categories/${encodeURIComponent(r.categoryId)}`} className="group block rounded focus-visible:outline-2">{row}</Link> : row}</li>;
      })}
    </ul>
  );
}

function BudgetPace({ budgets }: { budgets: AnalyticsData["budgets"] }) {
  const { money } = useFormat();
  const rows = [...budgets.items].filter((b) => b.budget > 0).sort((a, b) => b.spent / b.budget - a.spent / a.budget).slice(0, 5);
  if (!rows.length) return <Nothing>Set a monthly limit for a category and its progress will show here.</Nothing>;
  return (
    <ul className="space-y-2.5">
      {rows.map((b) => {
        const left = b.budget - b.spent;
        return (
          <li key={b.categoryId}>
            <p className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate">{b.name}</span>
              <span className={cn("amount shrink-0 font-semibold", left < 0 && "text-negative")}>{money(Math.abs(left))} {left < 0 ? "over" : "left"}</span>
            </p>
            <Meter pct={(b.spent / b.budget) * 100} color="var(--brand)" over={left < 0} />
          </li>
        );
      })}
    </ul>
  );
}

type Outlook = { start: string; end: string; opening: number; days: { date: string; balance: number }[] };

/** The household balance for the next 30 days, from the same forecast as Planning. */
function ForecastLine({ workspace, revision }: { workspace: string; revision: unknown }) {
  const ready = useTrackerReady();
  const { balanceMoney } = useFormat();
  const [data, setData] = useState<Outlook | null>(null), [error, setError] = useState("");
  const [attempt, again] = useState(0);
  useEffect(() => {
    const reload = () => again((n) => n + 1);
    window.addEventListener("ledger-changed", reload); window.addEventListener("forecast-changed", reload);
    return () => { window.removeEventListener("ledger-changed", reload); window.removeEventListener("forecast-changed", reload); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    loadBalanceForecast(workspace, { account: null, horizon: "30", scenario: "base", includeExpectedPay: false }).then((result) => {
      if (!active) return;
      if (!result.ok) return setError(result.error);
      const { start, end, opening, projection } = result.value;
      setError("");
      setData(projection && end ? { start, end, opening: Number(opening), days: projection.days.map((d) => ({ date: d.date, balance: Number(d.balance) })) } : null);
    }).catch(() => { if (active) setError("Couldn’t load the forecast."); });
    return () => { active = false; };
  }, [ready, workspace, revision, attempt]);
  if (error) return <p role="alert" className="py-6 text-center text-xs">{error} <button type="button" className="text-brand underline" onClick={() => again((n) => n + 1)}>Try again</button></p>;
  if (!data) return <p role="status" className="py-6 text-center text-xs text-muted-foreground">Working out your next 30 days…</p>;

  const from = Date.parse(data.start), span = Math.max(1, Date.parse(data.end) - from);
  const points = [{ date: data.start, balance: data.opening }, ...data.days];
  const last = points[points.length - 1];
  const low = points.reduce((a, b) => (b.balance < a.balance ? b : a));
  const min = Math.min(...points.map((p) => p.balance)), max = Math.max(...points.map((p) => p.balance));
  const x = (d: string) => ((Date.parse(d) - from) / span) * 100;
  const y = (v: number) => (max === min ? 45 : 82 - ((v - min) / (max - min)) * 72);
  // Balances move in steps on the day something happens, so the line does too.
  const line = points.reduce((d, p, i) => (i ? `${d}H${x(p.date).toFixed(2)}V${y(p.balance).toFixed(2)}` : `M0 ${y(p.balance).toFixed(2)}`), "") + "H100";
  return (
    <>
      <div className="relative h-24" role="img" aria-label={`Balance goes from ${balanceMoney(data.opening)} today to ${balanceMoney(last.balance)} on ${shortDay(data.end)}`}>
        <svg viewBox="0 0 100 90" preserveAspectRatio="none" className="h-full w-full text-brand" aria-hidden>
          <path d={`${line}V90H0Z`} fill="currentColor" fillOpacity="0.1" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {low.balance < data.opening && <span aria-hidden className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-negative ring-2 ring-card" style={{ left: `${Math.min(98, Math.max(2, x(low.date)))}%`, top: `${(y(low.balance) / 90) * 100}%` }} />}
      </div>
      <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span>Today</span><span>{shortDay(data.end)}</span></p>
      <dl className="mt-2 grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-xs">
        <div><dt className="text-muted-foreground">Lowest, {low.date === data.start ? "today" : shortDay(low.date)}</dt><dd className={cn("amount text-sm font-semibold", low.balance < 0 && "text-negative")}>{balanceMoney(low.balance)}</dd></div>
        <div><dt className="text-muted-foreground">By {shortDay(data.end)}</dt><dd className={cn("amount text-sm font-semibold", last.balance < 0 && "text-negative")}>{balanceMoney(last.balance)}</dd></div>
      </dl>
    </>
  );
}

/** One month for the calendar: daily totals reach back a year, so an older or longer period falls back to this month. */
function calendarMonth(analytics: AnalyticsData, rangeType: RangeType, date: string) {
  const now = todayISO().slice(0, 7);
  const wanted = rangeType === "day" || rangeType === "week" || rangeType === "month" ? date.slice(0, 7) : now;
  return `${wanted}-01` >= (analytics.daily[0]?.date ?? todayISO()) && wanted <= now ? wanted : now;
}
const changedNote = (rangeLabel: string, rangeEnd: string, comparedWith: string | null) =>
  comparedWith ? `${rangeLabel}${rangeEnd > format(addDays(parseISO(todayISO()), 1), "yyyy-MM-dd") ? " so far" : ""}, compared with ${comparedWith}` : rangeLabel;
const span = (monthly: MonthTotal[]) => monthly.length ? `${format(addMonths(parseISO(`${monthly.at(-1)!.key}-01`), -5), "MMMM")} to ${format(parseISO(`${monthly.at(-1)!.key}-01`), "MMMM yyyy")}` : undefined;
const calendarNote = (month: string) => `${format(parseISO(`${month}-01`), "MMMM yyyy")} · the deeper the green, the more you spent`;

/** The four panels Insights shows under its summary, from data it has already loaded. */
export function InsightPanels({ workspace, analytics, transactions, rangeType, rangeLabel, rangeStart, rangeEnd }: {
  workspace: string; analytics: AnalyticsData; transactions: TransactionDTO[]; rangeType: RangeType; rangeLabel: string; rangeStart: string; rangeEnd: string;
}) {
  const month = calendarMonth(analytics, rangeType, rangeStart);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Income and spending" note={span(analytics.monthly)}><MonthsChart monthly={analytics.monthly} current={month} /></Panel>
      <Panel title="Spending calendar" note={calendarNote(month)}><SpendingCalendar daily={analytics.daily} month={month} /></Panel>
      <Panel title="What changed" note={changedNote(rangeLabel, rangeEnd, analytics.comparedWith)}><WhatChanged deltas={analytics.categoryDeltas} hasPrevious={analytics.comparedWith !== null} /></Panel>
      <Panel title="Next 30 days" note="Your balance with known bills and income" action={{ href: "/?tab=planning#balance-forecast", label: "Forecast" }}><ForecastLine workspace={workspace} revision={transactions} /></Panel>
    </div>
  );
}

export function OverviewAnalysis({ workspace, transactions, rangeType, rangeLabel, rangeEnd, anchor }: {
  workspace: string; transactions: TransactionDTO[]; rangeType: RangeType; rangeLabel: string; rangeEnd: string; anchor: string;
}) {
  const { data, error, retry } = useRemoteData<{ analytics: AnalyticsData; netWorth: NetWorthPoint[] }>(
    `/api/workspace-section?section=analytics&range=${rangeType}&date=${anchor}&workspace=${encodeURIComponent(workspace)}`, transactions);
  if (error) return <div role="alert" className="dashboard-panel flex flex-wrap items-center gap-3 p-4 text-sm">{error}<Button size="sm" variant="outline" onClick={retry}>Try again</Button></div>;
  if (!data) return <p role="status" className="dashboard-panel p-4 text-sm text-muted-foreground">Loading your analysis…</p>;

  const { analytics, netWorth } = data;
  const month = calendarMonth(analytics, rangeType, anchor);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Income and spending" note={span(analytics.monthly)} action={{ href: "/?tab=analytics", label: "All insights" }}>
          <MonthsChart monthly={analytics.monthly} current={month} />
        </Panel>
        <CategoryDonut transactions={transactions} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {netWorth.length >= 2 ? <NetWorthChart series={netWorth} /> : <Panel title="Net worth over time"><Nothing>This fills in once you have two months of history.</Nothing></Panel>}
        <Panel title="Spending calendar" note={calendarNote(month)}>
          <SpendingCalendar daily={analytics.daily} month={month} />
        </Panel>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="What changed" note={changedNote(rangeLabel, rangeEnd, analytics.comparedWith)}>
          <WhatChanged deltas={analytics.categoryDeltas} hasPrevious={analytics.comparedWith !== null} />
        </Panel>
        <Panel title="Budgets this month" note={`Day ${analytics.budgets.dayOfMonth} of ${analytics.budgets.daysInMonth}`} action={{ href: "/?tab=planning#monthly-budgets", label: "Limits" }}>
          <BudgetPace budgets={analytics.budgets} />
        </Panel>
        <Panel title="Next 30 days" note="Your balance with known bills and income" action={{ href: "/?tab=planning#balance-forecast", label: "Forecast" }} className="md:col-span-2 xl:col-span-1">
          <ForecastLine workspace={workspace} revision={transactions} />
        </Panel>
      </div>
    </div>
  );
}
