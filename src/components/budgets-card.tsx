"use client";

import Link from "next/link";
import { ChevronRight, SlidersHorizontal, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { BudgetManager } from "@/components/budget-manager";
import { useFormat } from "@/components/settings-provider";
import { cn } from "@/lib/utils";
import type { BudgetProgressDTO, CategoryDTO } from "@/lib/queries";

export function BudgetsCard({
  budgets,
  categories,
  canEdit = true,
}: {
  budgets: BudgetProgressDTO[];
  categories: CategoryDTO[];
  canEdit?: boolean;
}) {
  const { money, balanceMoney } = useFormat();

  const totalBudget = budgets.reduce((s, b) => s + b.budget, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const totalPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
  const overBudgetCount = budgets.filter((b) => b.spent > b.budget).length;

  return (
    <div className="dashboard-panel p-4 sm:p-5">
      {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Category budgets
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Total spent: <span className="tabular-nums font-semibold text-foreground">{balanceMoney(totalSpent)}</span> of{" "}
              <span className="tabular-nums font-semibold text-foreground">{money(totalBudget)}</span> ({totalPct}%)
            </p>
          </div>

          <div className="flex items-center gap-2">
            {overBudgetCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-negative/10 px-2.5 py-1 text-xs font-bold text-negative ring-1 ring-negative/25">
                <ShieldAlert className="size-3.5" />
                {overBudgetCount} exceeded
              </span>
            )}
            {canEdit && (
              <BudgetManager
                budgets={budgets}
                categories={categories}
                trigger={
                  <Button variant="outline" size="sm" className="h-9 rounded-xl px-3 text-xs font-semibold gap-1.5 hover:border-brand/40">
                    <SlidersHorizontal className="size-3.5" />
                    Manage limits
                  </Button>
                }
              />
            )}
          </div>
        </div>

        {/* Content */}
        {budgets.length === 0 ? (
          <div className="py-10 text-center">
            <div className="mx-auto mb-3 grid size-10 place-items-center rounded-md bg-muted">
              <ShieldCheck className="size-5" />
            </div>
            <h3 className="text-lg font-bold">No monthly budgets yet</h3>
            <p className="mx-auto mt-1 max-w-md text-base text-muted-foreground">
              Set a monthly limit on the categories that matter, such as money sent abroad or car costs. Limits are suggested from your last three months, and Overview flags a category once it reaches 80%.
            </p>
            {canEdit && (
              <div className="mt-4">
                <BudgetManager
                  budgets={budgets}
                  categories={categories}
                  trigger={
                    <Button >
                      Set first budget
                    </Button>
                  }
                />
              </div>
            )}
          </div>
        ) : (
          <div className="sign-rows">
            {budgets.map((b) => {
              const pct = b.budget > 0 ? Math.round((b.spent / b.budget) * 100) : 0;
              const over = b.spent > b.budget;
              const remaining = b.budget - b.spent;

              return (
                <div
                  key={b.categoryId}
                  className="group/item py-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Link
                      href={`/categories/${b.categoryId}`}
                      className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
                    >
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-md"
                        style={{ backgroundColor: `${b.color}1c`, color: b.color }}
                      >
                        <Icon name={b.icon} size={20} />
                      </span>
                      <span className="truncate text-base font-semibold hover:underline">
                        {b.name}
                      </span>
                      <ChevronRight className="size-3 text-muted-foreground opacity-60 group-hover/item:opacity-100 group-hover/item:translate-x-0.5 transition-transform duration-150 motion-reduce:transition-none motion-reduce:transform-none" />
                    </Link>

                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 tabular-nums text-xs font-bold ring-1 shrink-0",
                        over
                          ? "bg-negative/10 text-negative ring-negative/25"
                          : pct >= 80
                            ? "bg-caution-surface text-caution ring-caution/30"
                            : "bg-muted text-muted-foreground ring-border/80",
                      )}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between items-baseline gap-3 text-sm">
                      <span className="amount text-base font-bold">
                        {balanceMoney(b.spent)}{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                          / {money(b.budget)}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "tabular-nums text-sm font-semibold",
                          over ? "text-negative" : "text-muted-foreground",
                        )}
                      >
                        {over ? `${money(Math.abs(remaining))} over` : `${money(remaining)} left`}
                      </span>
                    </div>

                    <div className="h-3 w-full overflow-hidden rounded-sm bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-sm",
                          over ? "bg-negative" : pct >= 80 ? "bg-caution" : "bg-brand",
                        )}
                        style={{ width: `${Math.max(0,Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}
