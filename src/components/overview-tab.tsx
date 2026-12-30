"use client";

import { ArrowRight, Plus } from "lucide-react";
import {use, type ReactNode} from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {MerchantRulesContext, useSettings} from "./settings-provider";
import {CustomiseOverview, useOverviewLayout, type OverviewSectionId} from "./overview-layout";
import {OverviewDecisions} from "./overview-decisions";
import { AccountsSection } from "./accounts-section";
import { OverviewCards } from "./overview-cards";
import { OverviewGlance } from "./overview-glance";
import { MoneyMapPanel } from "./money-map";
import { OverviewAnalysis } from "./overview-analysis";
import { SummaryCards } from "./summary-cards";
import { TransactionDialog } from "./transaction-dialog";
import { Button } from "./ui/button";
import { TransactionRows } from "./transactions-list";
import { MoneyBrief } from "./money-brief";
import { PaydayPrompt, useGoalPlan } from "./goal-saving";
import { RadarPanel } from "./radar-panel";
import { type RangeType } from "@/lib/dates";
import type {
  AccountDTO,
  BudgetProgressDTO,
  CategoryDTO,
  RecurringDTO,
  TransactionDTO,
  TransferDTO,
  Comparison,
} from "@/lib/queries";

export function OverviewTab({
  workspace,
  accounts,
  transactions,
  recentTransactions = transactions,
  transferCount,
  transfers,
  categories,
  totalBalance,
  rangeLabel,
  rangeType,
  rangeStart,
  rangeEnd,
  anchor,
  comparison,
  canEdit = true,
  budgets,
  recurring,
  emailsWaiting = 0,
  onActivity,
  onPlanning,
}: {
  workspace:string;
  accounts: AccountDTO[];
  transactions: TransactionDTO[];
  recentTransactions?: TransactionDTO[];
  transferCount?: number;
  transfers: TransferDTO[];
  categories: CategoryDTO[];
  totalBalance: number;
  rangeLabel: string;
  rangeType: RangeType;
  rangeStart: string;
  rangeEnd: string;
  anchor: string;
  comparison?: Comparison | null;
  canEdit?: boolean;
  budgets: BudgetProgressDTO[];
  recurring: RecurringDTO[];
  emailsWaiting?: number;
  onActivity: () => void;
  onPlanning: () => void;
}) {
  const decisions=use(MerchantRulesContext);
  const goalPlan=useGoalPlan(workspace,decisions&&canEdit);
  const activityParams=new URLSearchParams(useSearchParams().toString());
  activityParams.set("tab","transactions");
  activityParams.set("type","expense");
  const insights=new URLSearchParams(activityParams);
  insights.set("tab","analytics");insights.delete("type");
  const insightsHref=`/?${insights}`;
  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const expense = transactions
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);

  const activeAccounts = accounts.filter((a) => !a.archived);
  const fresh =
    accounts.every((a) => a.income === 0 && a.expense === 0) &&
    transfers.length === 0;

  const watch = budgets
    .filter((b) => b.budget > 0 && b.spent / b.budget >= 0.8)
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget);

  const upcoming = recurring
    .filter(
      (r) =>
        (!r.endDate || r.nextDate <= r.endDate) &&
        (r.maxOccurrences === null || r.occurrenceCount < r.maxOccurrences),
    )
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
    .slice(0, 3);

  const net = income - expense;
  const { actor } = useSettings();
  const { layout } = useOverviewLayout(workspace, actor ?? "me");
  const sections = renderSections({
    workspace, decisions, accounts, transactions, recentTransactions, transferCount, transfers, categories,
    totalBalance, rangeLabel, rangeType, rangeStart, rangeEnd, anchor, comparison, canEdit, budgets, recurring, emailsWaiting,
    onActivity, onPlanning, activityParams, insightsHref, income, expense, net, watch, upcoming,
  });

  return (
    <div className="overview-layout space-y-4 sm:space-y-5">
      {/* Onboarding State */}
      {fresh && canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[var(--panel-edge)] bg-card p-6 shadow-xs">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Welcome to your finances
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Add your first transaction to start seeing analytics, account trends, and budget tracking.
            </p>
          </div>
          <TransactionDialog
            accounts={activeAccounts}
            categories={categories}
            trigger={
              <Button className="rounded-xl font-semibold shadow-xs">
                <Plus className="size-4" />
                Add transaction
              </Button>
            }
          />
        </div>
      )}

      <PaydayPrompt workspace={workspace} plan={goalPlan} />
      {layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => <div key={id} className="min-w-0 empty:hidden">{sections[id]}</div>)}
      <div className="flex justify-end">
        <CustomiseOverview workspace={workspace} actor={actor ?? "me"} />
      </div>
    </div>
  );
}

function renderSections(p: {
  workspace: string; decisions: boolean; accounts: AccountDTO[]; transactions: TransactionDTO[];
  recentTransactions: TransactionDTO[]; transferCount?: number; transfers: TransferDTO[]; categories: CategoryDTO[];
  totalBalance: number; rangeLabel: string; rangeType: RangeType; rangeStart: string; rangeEnd: string; anchor: string;
  comparison?: Comparison | null; canEdit: boolean; budgets: BudgetProgressDTO[];
  recurring: RecurringDTO[]; emailsWaiting: number; onActivity: () => void; onPlanning: () => void; activityParams: URLSearchParams; insightsHref: string;
  income: number; expense: number; net: number; watch: BudgetProgressDTO[]; upcoming: RecurringDTO[];
}): Record<OverviewSectionId, ReactNode> {
  const { workspace, decisions, accounts, transactions, recentTransactions, transferCount, transfers, categories,
    totalBalance, rangeLabel, rangeType, rangeStart, rangeEnd, anchor, comparison, canEdit, budgets, recurring, emailsWaiting,
    onActivity, onPlanning, activityParams, insightsHref, income, expense, net, watch, upcoming } = p;
  return {
    summary: (
      <SummaryCards
        accounts={accounts}
        recurring={recurring}
        totalBalance={totalBalance}
        income={income}
        expense={expense}
        net={net}
        rangeLabel={rangeLabel}
        accountsCount={accounts.length}
        comparison={comparison}
        decisionView={decisions}
        transactions={transactions}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
      />
    ),
    glance: <OverviewGlance transactions={transactions} categories={categories} recurring={recurring} insightsHref={insightsHref} />,
    cards: <OverviewCards key={workspace} accounts={accounts} categories={categories} canEdit={canEdit} />,
    accounts: (
      <AccountsSection
        accounts={accounts}
        categories={categories}
        canEdit={canEdit}
        showTotal={false}
        compact
      />
    ),
    planning: decisions
      ? <OverviewDecisions key={workspace} workspace={workspace} budgets={budgets} categories={categories} recurring={recurring} emailsWaiting={emailsWaiting}/>
      : <MoneyBrief recurring={recurring} budgets={budgets} expense={expense} comparison={comparison} rangeLabel={rangeLabel} />,
    activity: (
      <div className={decisions?"min-w-0":"grid items-start gap-4 min-[1200px]:items-stretch min-[1200px]:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]"}>
        <div className="grid min-w-0">
          <section className="dashboard-panel flex flex-col justify-between p-4 sm:p-5">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-foreground">
                    Recent activity
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Income and expenses · {rangeLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                {decisions&&<Link href={`/?${activityParams}`} className="text-xs font-medium text-brand hover:underline">View expenses</Link>}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onActivity}
                  className="group/btn gap-1 text-xs font-medium text-muted-foreground hover:text-foreground rounded-lg focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.98] disabled:opacity-50"
                >
                  <span>View all</span>
                  <ArrowRight className="size-3.5 transition-transform motion-reduce:transition-none motion-reduce:transform-none group-hover/btn:translate-x-0.5" />
                </Button>
                </div>
              </div>
              <TransactionRows
                transactions={recentTransactions.slice(0, 5)}
                accounts={accounts}
                categories={categories}
                canEdit={false}
                emptyMessage="No transactions in this period."
              />
            </div>
            {(transferCount ?? transfers.length) > 0 && (
              <button
                type="button"
                onClick={onActivity}
                className="mt-3 flex min-h-11 items-center gap-1.5 text-xs font-medium text-brand hover:underline cursor-pointer sm:min-h-8 focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.98] disabled:opacity-50"
              >
                <span>
                  View {transferCount ?? transfers.length} transfer
                  {(transferCount ?? transfers.length) === 1 ? "" : "s"}
                </span>
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </section>
        </div>
        {!decisions&&<RadarPanel watch={watch} upcoming={upcoming} onPlanning={onPlanning} />}
      </div>
    ),
    map: <MoneyMapPanel transactions={transactions} rangeLabel={rangeLabel} />,
    analysis: <OverviewAnalysis workspace={workspace} transactions={transactions} rangeType={rangeType} rangeLabel={rangeLabel} rangeEnd={rangeEnd} anchor={anchor} />,
  };
}
