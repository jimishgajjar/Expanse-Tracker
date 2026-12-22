"use client";

import { WhatIf } from "./safe-to-spend";
import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {use,useCallback,useEffect,useRef,useState} from "react";
import {MerchantRulesContext} from "./settings-provider";
import {BalanceForecast} from "./balance-forecast";
import {MonthlyPlanner} from "./monthly-planner";
import { HouseholdCheckIn } from "./weekly-household-check-in";
import { WeeklyReview } from "./weekly-review";
import { weeklyHouseholdCheckIn } from "@/lib/weekly-household";
import {
  CalendarDays,
  Handshake,
  Target,
  Clock,
  CheckCircle2,
  AlertCircle,
  Repeat,
} from "lucide-react";
import { BudgetsCard } from "./budgets-card";
import { useFormat } from "./settings-provider";
import { shortDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type {
  AccountDTO,
  BudgetProgressDTO,
  CategoryDTO,
  GoalDTO,
  RecurringDTO,
  SplitData,
} from "@/lib/queries";

const PARTS = [
  { id: "bills", label: "This week and bills" },
  { id: "forecast", label: "Forecast" },
  { id: "budgets", label: "Budgets" },
  { id: "goals", label: "Goals and shared" },
] as const;
type Part = (typeof PARTS)[number]["id"];

export function PlanningTab({
  workspace,
  forecastAccounts,
  budgets,
  categories,
  recurring,
  goals,
  split,
  canEdit,
}: {
  workspace:string;
  forecastAccounts:AccountDTO[];
  budgets: BudgetProgressDTO[];
  categories: CategoryDTO[];
  accounts: AccountDTO[];
  recurring: RecurringDTO[];
  goals: GoalDTO[];
  split: SplitData;
  canEdit: boolean;
}) {
  const { money } = useFormat();
  const localPlanning=use(MerchantRulesContext);
  const root=useRef<HTMLDivElement>(null);
  const [part,setPart]=useState<Part>("bills");
  // Every part stays mounted, so half-typed amounts survive a switch and links into a
  // part (#balance-forecast, #goal-…) can find their target, open its part and go there.
  const reveal=useCallback((id:string)=>{
    const target=id?document.getElementById(id):null;
    const owner=target?.closest<HTMLElement>("[data-part]");
    if(!target||!owner||!root.current?.contains(owner))return false;
    setPart(owner.dataset.part as Part);
    for(let d=target.closest("details");d;d=d.parentElement?.closest("details")??null)d.open=true;
    requestAnimationFrame(()=>target.scrollIntoView({block:"start",behavior:"instant"}));
    return true;
  },[]);
  // The panels fill in after Planning mounts, so a linked section can appear late or be
  // pushed down. Hold on to it while the page settles, until the person moves the page.
  useEffect(()=>{
    let stop=()=>{};
    const go=()=>{
      stop();
      const id=decodeURIComponent(window.location.hash.slice(1));
      if(!id||!root.current)return;
      const settle=new ResizeObserver(()=>{reveal(id);});
      const moved=["wheel","touchstart","keydown","pointerdown"] as const;
      const timer=setTimeout(()=>stop(),6000);
      stop=()=>{settle.disconnect();clearTimeout(timer);moved.forEach((e)=>window.removeEventListener(e,stop));};
      moved.forEach((e)=>window.addEventListener(e,stop,{passive:true}));
      settle.observe(root.current);
      reveal(id);
    };
    const frame=requestAnimationFrame(go);
    window.addEventListener("hashchange",go);
    return ()=>{cancelAnimationFrame(frame);stop();window.removeEventListener("hashchange",go);};
  },[reveal]);
  const day = todayISO();
  const today = parseISO(day);
  const checkIn = weeklyHouseholdCheckIn(workspace, day, split, recurring, goals);

  // Normalized monthly equivalent calculation
  const monthlyEquivalent = (amount: number, freq: string) => {
    switch (freq.toLowerCase()) {
      case "daily":
        return amount * 30.4;
      case "weekly":
        return (amount * 52) / 12;
      case "bi-weekly":
      case "biweekly":
        return (amount * 26) / 12;
      case "quarterly":
        return amount / 3;
      case "yearly":
      case "annual":
      case "annually":
        return amount / 12;
      default:
        return amount;
    }
  };

  const totalMonthlyCommitments = recurring
    .filter((r) => r.type === "expense")
    .reduce((sum, r) => sum + monthlyEquivalent(r.amount, r.frequency), 0);

  const isSettled = (checkIn?.reimbursements.length ?? split.balances.length) === 0;

  return (
    <div
      ref={root}
      className="space-y-5"
      onClick={(e)=>{
        // Next's own links change the hash without a hashchange event.
        const link=(e.target as HTMLElement).closest("a");
        if(link?.hash)reveal(decodeURIComponent(link.hash.slice(1)));
      }}
    >
      <div className="segmented" role="group" aria-label="Parts of planning">
        {PARTS.map((p)=><button key={p.id} type="button" aria-pressed={part===p.id} onClick={()=>setPart(p.id)}>{p.label}</button>)}
      </div>
      <div data-part="bills" hidden={part!=="bills"} className="space-y-5">
      {checkIn && <WeeklyReview key={workspace} workspace={workspace} sources={{ bills: recurring, goals, splits: split }} fallback={<HouseholdCheckIn review={checkIn} />} />}
      <section id="upcoming-payments" className="dashboard-panel scroll-mt-4 p-4 sm:p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Subscriptions and bills
              </h2>
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {recurring.length} active
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Scheduled bills, fixed commitments, and subscriptions (≈{" "}
              <strong className="text-foreground">{money(totalMonthlyCommitments)}</strong>/month)
            </p>
          </div>
          {canEdit && (
            <Link href="/?tab=recurring" className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted">
              <CalendarDays className="size-4" aria-hidden />
              Open subscriptions & bills
            </Link>
          )}
        </div>

        <div className="divide-y divide-border/60">
          {[...recurring]
            .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
            .map((r) => {
              const ended =
                (r.endDate && r.nextDate > r.endDate) ||
                (r.maxOccurrences !== null &&
                  r.occurrenceCount >= r.maxOccurrences);

              const date = parseISO(r.nextDate);
              const daysLeft = differenceInCalendarDays(date, today);
              const isDueSoon = !ended && daysLeft >= 0 && daysLeft <= 7;
              const isOverdue = !ended && daysLeft < 0;

              const normalizedMonth = monthlyEquivalent(r.amount, r.frequency);
              const isNonMonthly = r.frequency.toLowerCase() !== "monthly";

              return (
                <div
                  key={r.id}
                  id={`schedule-${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-muted/30 px-2 -mx-2 rounded-xl transition-colors duration-150 motion-reduce:transition-none"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl border",
                        isOverdue
                          ? "bg-negative/10 text-negative border-negative/20"
                          : isDueSoon
                            ? "bg-caution-surface text-caution border-caution/30"
                            : "bg-muted text-muted-foreground border-border/60",
                      )}
                    >
                      <Repeat className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {r.note || "Recurring " + r.type}
                        </p>
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground capitalize">
                          {r.frequency}
                        </span>
                        {isDueSoon && (
                          <span className="rounded-full bg-caution-surface px-2 py-0.5 text-xs font-bold text-caution ">
                            {daysLeft === 0 ? "Due today" : `Due in ${daysLeft}d`}
                          </span>
                        )}
                        {isOverdue && (
                          <span className="rounded-full bg-negative/10 px-2 py-0.5 text-xs font-bold text-negative">
                            Overdue
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" />
                          <span>{ended ? "Ended" : "Next: " + shortDay(r.nextDate)}</span>
                        </span>
                        {isNonMonthly && (
                          <span>· ≈ {money(normalizedMonth)}/mo</span>
                        )}
                        {r.maxOccurrences !== null && (
                          <span>
                            · {r.occurrenceCount}/{r.maxOccurrences} completed
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        "amount text-sm sm:text-base font-bold tabular-nums",
                        r.type === "income" ? "text-positive" : "text-foreground",
                      )}
                    >
                      {r.type === "income" ? "+" : "−"}
                      {money(r.amount)}
                    </p>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {r.autoPost ? "Automatic" : "Manual review"}
                    </span>
                  </div>
                </div>
              );
            })}

          {!recurring.length && (
            <div className="py-8 text-center text-muted-foreground text-xs">
              No recurring bills or scheduled payments found.
            </div>
          )}
        </div>
      </section>

      </div>

      <div data-part="forecast" hidden={part!=="forecast"} className="space-y-5">
        {localPlanning&&<BalanceForecast workspace={workspace} accounts={forecastAccounts} canEdit={canEdit}/>}
        <WhatIf accounts={forecastAccounts} recurring={recurring} />
      </div>

      <div data-part="budgets" hidden={part!=="budgets"} className="space-y-5">
        <div id="monthly-budgets" className="scroll-mt-4">
          <BudgetsCard budgets={budgets} categories={categories} canEdit={canEdit} />
        </div>
        {localPlanning&&<MonthlyPlanner workspace={workspace} categories={categories} budgets={budgets} goals={goals} canEdit={canEdit}/>}
      </div>

      <div data-part="goals" hidden={part!=="goals"} className="space-y-5">
      <section id="savings-goals" className="dashboard-panel p-4 sm:p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Savings goals
              </h2>
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {goals.length} target{goals.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Long-term savings milestones and targets.
            </p>
          </div>
          {canEdit && (
            <Link href="/?tab=goals" className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted">
              <Target className="size-4" aria-hidden />
              Open savings goals
            </Link>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100));
            const remaining = Math.max(0, g.targetAmount - g.savedAmount);
            const isCompleted = remaining === 0;

            return (
              <div
                key={g.id}
                id={`goal-${g.id}`}
                className="rounded-xl border border-border/70 bg-card p-4 transition-colors duration-150 hover:border-brand/40"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-sm text-foreground truncate">
                      {g.name}
                    </span>
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-2 py-0.2 text-xs font-bold text-positive">
                        <CheckCircle2 className="size-3" />
                        Completed
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-brand rounded-md bg-brand/10 px-2 py-0.5">
                    {pct}%
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-muted my-2.5">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      isCompleted ? "bg-positive" : "bg-brand",
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex justify-between items-baseline text-xs mt-2">
                  <span className="font-semibold text-foreground">
                    <span className="amount">{money(g.savedAmount)}</span>{" "}
                    <span className="font-normal text-muted-foreground text-xs">
                      of <span className="amount">{money(g.targetAmount)}</span>
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {Boolean(g.openingProgress)&&!g.openingReviewed&&<a href="#goal-opening-review" className="mr-2 text-brand underline">Review opening entry</a>}
                    {isCompleted ? "Goal achieved" : `${money(remaining)} remaining`}
                  </span>
                </div>
                {g.openingProgress!==undefined&&<p className="mt-1 text-xs text-muted-foreground">{money(g.reserved??0)} reserved in accounts · {money(g.outside??0)} confirmed separate savings</p>}
                {g.deadline && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Target deadline: {g.deadline}
                  </p>
                )}
              </div>
            );
          })}
          {!goals.length && (
            <div className="col-span-full py-8 text-center text-xs text-muted-foreground">
              Give your next savings target a name and amount to track progress.
            </div>
          )}
        </div>
      </section>

      <section id="shared-expenses" className="dashboard-panel flex scroll-mt-4 flex-col justify-between p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Shared household expenses
              </h2>
              {isSettled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-2 py-0.5 text-xs font-bold text-positive">
                  <CheckCircle2 className="size-3" />
                  {checkIn ? "Settled up" : "Your balances settled"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-caution-surface px-2 py-0.5 text-xs font-bold text-caution ">
                  <AlertCircle className="size-3" />
                  Balances active
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Review who paid, who owes money, and which shared expenses are still open.
            </p>
          </div>
          <Link href="/?tab=split" className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted">
              <Handshake className="size-4" aria-hidden />
              Open shared expenses
            </Link>
        </div>
      </section>
      </div>
    </div>
  );
}
