"use client";

import { useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChartNoAxesCombined } from "lucide-react";
import { Button } from "./ui/button";
import { useFormat } from "./settings-provider";
import { cn } from "@/lib/utils";
import { bucketize } from "@/lib/buckets";
import type { RangeType } from "@/lib/dates";
import type { TransactionDTO } from "@/lib/queries";

export function TrendChart({
  transactions,
  rangeType,
  start,
  end,
}: {
  transactions: TransactionDTO[];
  rangeType: RangeType;
  start: string;
  end: string;
}) {
  const { money, signedMoney, axisMoney } = useFormat();
  const id = useId();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [activeSeries, setActiveSeries] = useState<"all" | "income" | "expense">("all");

  const data = useMemo(
    () =>
      bucketize(
        transactions.map((t) => ({
          type: t.type,
          amount: t.amount,
          date: t.date,
        })),
        rangeType,
        start,
        end,
      ),
    [transactions, rangeType, start, end],
  );

  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const hasActivity = data.some((d) => d.income > 0 || d.expense > 0);
  const index = data.findIndex((d) => d.key === selectedKey);
  const selected = data[index] ?? null;

  const move = (direction: number) =>
    setSelectedKey(
      data[Math.min(data.length - 1, Math.max(0, index + direction))]?.key ??
        null,
    );

  const selectedNet = selected ? selected.income - selected.expense : 0;

  return (
    <section aria-label="Income and spending chart" className="dashboard-panel flex min-w-0 flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-y-2 border-b border-border/60 pb-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Income and spending
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Income above the line, spending below it
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveSeries(activeSeries === "income" ? "all" : "income")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-brand",
              activeSeries === "income"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="size-2 rounded-full bg-flow-in" />
            Income
          </button>
          <button
            type="button"
            onClick={() => setActiveSeries(activeSeries === "expense" ? "all" : "expense")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-brand",
              activeSeries === "expense"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="size-2 rounded-full bg-flow-out" />
            Expense
          </button>
        </div>
      </div>

      <div className="flex-1">
        {!hasActivity ? (
          <div className="grid min-h-52 place-content-center text-center">
            <div className="mx-auto mb-3 grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
              <ChartNoAxesCombined className="size-5" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              No income or expenses in this period
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Choose another period or record your first transaction.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-3 text-[11px] text-muted-foreground">
              Hover or tap a bar, or use the arrow buttons to inspect exact totals.
            </p>

            <div className="flex gap-2">
              {/* Y-axis markers */}
              <div
                aria-hidden
                className="flex h-44 min-w-12 shrink-0 flex-col justify-between text-right text-[10px] font-medium text-muted-foreground tabular-nums select-none"
              >
                <span>{axisMoney(max)}</span>
                <span>{axisMoney(0)}</span>
                <span>{axisMoney(-max)}</span>
              </div>

              {/* Chart bars area */}
              <div className="min-w-0 flex-1 overflow-x-auto pb-2">
                <div
                  className="relative flex gap-1 pt-1"
                  style={{ minWidth: `${data.length * 12}px` }}
                >
                  {/* Subtle horizontal grid lines */}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-1 flex h-44 flex-col justify-between select-none"
                  >
                    <span className="border-t border-border/60" />
                    {/* The zero line: income rises from it, spending hangs below it. */}
                    <span className="border-t border-foreground/25" />
                    <span className="border-t border-border/60" />
                  </div>

                  {data.map((d, i) => {
                    const isSelected = selectedKey === d.key;
                    const showIncome = activeSeries === "all" || activeSeries === "income";
                    const showExpense = activeSeries === "all" || activeSeries === "expense";

                    return (
                      <button
                        key={d.key}
                        type="button"
                        aria-label={`${d.label}: income ${money(d.income)}, expense ${money(d.expense)}`}
                        aria-pressed={isSelected}
                        aria-describedby={`${id}-detail`}
                        onMouseEnter={() => setSelectedKey(d.key)}
                        onFocus={() => setSelectedKey(d.key)}
                        onClick={() => setSelectedKey(d.key)}
                        className={cn(
                          "group relative min-w-0 flex-1 rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-offset-0 motion-reduce:transition-none",
                          isSelected ? "bg-brand/15" : "hover:bg-muted/40",
                        )}
                      >
                        <span className="grid h-44 grid-rows-2 px-0.5">
                          <span className="flex min-h-0 items-end justify-center">
                            {showIncome && (
                              <span
                                className={cn(
                                  "w-full max-w-5 rounded-t-[4px] bg-flow-in transition-[filter,opacity] duration-150 motion-reduce:transition-none",
                                  d.income > 0 && "min-h-0.5",
                                  "group-hover:brightness-110",
                                )}
                                style={{ height: `${(d.income / max) * 100}%` }}
                              />
                            )}
                          </span>
                          <span className="flex min-h-0 items-start justify-center">
                            {showExpense && (
                              <span
                                className={cn(
                                  "w-full max-w-5 rounded-b-[4px] bg-flow-out transition-[filter,opacity] duration-150 motion-reduce:transition-none",
                                  d.expense > 0 && "min-h-0.5",
                                  "group-hover:brightness-110",
                                )}
                                style={{ height: `${(d.expense / max) * 100}%` }}
                              />
                            )}
                          </span>
                        </span>

                        <span className="relative mt-2 block h-6 text-[10px] font-medium leading-4 text-muted-foreground">
                          {i % Math.max(1, Math.ceil(data.length / 8)) === 0 && (
                            <span className={cn("absolute left-1/2 -translate-x-1/2 whitespace-nowrap", isSelected && "text-foreground")}>
                              {d.label}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selected Key Details Bar */}
            <div
              id={`${id}-detail`}
              className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3"
            >
              <div aria-live="polite" className="text-xs">
                <p className="font-semibold text-foreground">
                  {selected?.label ?? "Select a date bar to inspect"}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                  {selected ? (
                    <>
                      <span>
                        Income:{" "}
                        <strong className="amount font-bold text-positive">
                          {money(selected.income)}
                        </strong>
                      </span>
                      <span>
                        Expense:{" "}
                        <strong className="amount font-bold text-negative">
                          {money(selected.expense)}
                        </strong>
                      </span>
                      <span
                        className={cn(
                          "amount rounded px-1.5 py-0.2 text-[11px] font-semibold",
                          selectedNet >= 0
                            ? "bg-positive/10 text-positive"
                            : "bg-negative/10 text-negative",
                        )}
                      >
                        Net: {signedMoney(selectedNet)}
                      </span>
                    </>
                  ) : (
                    <span>Exact date amounts will appear here.</span>
                  )}
                </div>
              </div>

              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-lg transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-label="Previous chart date"
                  disabled={index <= 0}
                  onClick={() => move(-1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-lg transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-label="Next chart date"
                  disabled={index === data.length - 1}
                  onClick={() => move(1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
