"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { ArrowRight, CalendarClock } from "lucide-react";
import { Icon } from "./icon";
import { useFormat } from "./settings-provider";
import { moneyMap } from "@/lib/money-map";
import { shortDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { CategoryDTO, RecurringDTO, TransactionDTO } from "@/lib/queries";

function Panel({ title, action, children }: { title: string; action: { href: string; label: string }; children: ReactNode }) {
  return (
    <section aria-label={title} className="dashboard-panel p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <Link href={action.href} className="group inline-flex items-center gap-1 rounded-full text-sm font-medium text-brand hover:underline">
          {action.label}<ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </Link>
      </div>
      {children}
    </section>
  );
}

const chip = "grid size-10 shrink-0 place-items-center rounded-[13px]";

/** The two questions asked most, answered side by side: where did it go, and what is due next. */
export function OverviewGlance({ transactions, categories, recurring, insightsHref }: {
  transactions: TransactionDTO[]; categories: CategoryDTO[]; recurring: RecurringDTO[]; insightsHref: string;
}) {
  const { money } = useFormat();
  const spending = useMemo(() => moneyMap(transactions)?.targets.filter((t) => t.kind !== "kept") ?? [], [transactions]);
  const total = spending.reduce((sum, t) => sum + t.value, 0);
  const largest = Math.max(1, ...spending.map((t) => t.value));
  const byId = new Map(categories.map((c) => [c.id, c]));

  const today = todayISO();
  const bills = recurring
    .filter((r) => r.type === "expense" && (!r.endDate || r.nextDate <= r.endDate) && (r.maxOccurrences === null || r.occurrenceCount < r.maxOccurrences))
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
    .slice(0, 5);
  const when = (iso: string) => {
    const days = differenceInCalendarDays(parseISO(iso), parseISO(today));
    if (days < 0) return `Was due ${shortDay(iso)}`;
    return days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `${shortDay(iso)} · in ${days} days`;
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Where it went" action={{ href: insightsHref, label: "All insights" }}>
        {spending.length ? (
          <ul className="grid gap-3.5">
            {spending.map((t) => {
              const row = (
                <>
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={cn("min-w-0 truncate font-medium", t.categoryId && "group-hover:text-brand")}>{t.name}</span>
                    <span className="shrink-0"><span className="amount font-semibold">{money(t.value)}</span>
                      <span className="ml-2 inline-block w-9 text-right text-xs text-muted-foreground">{Math.max(1, Math.round((t.value / total) * 100))}%</span></span>
                  </span>
                  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-muted">
                    <span className={cn("grow-x block h-full rounded-full transition-[width] duration-500", t.kind === "other" ? "bg-brand/35" : "bg-brand")} style={{ width: `${(t.value / largest) * 100}%` }} />
                  </span>
                </>
              );
              return <li key={t.key}>{t.categoryId ? <Link href={`/categories/${encodeURIComponent(t.categoryId)}`} className="group block rounded-lg">{row}</Link> : row}</li>;
            })}
          </ul>
        ) : <p className="py-8 text-center text-sm text-muted-foreground">No spending in this period yet.</p>}
      </Panel>

      <Panel title="Next bills" action={{ href: "/?tab=recurring", label: bills.length ? "All bills" : "Add a bill" }}>
        {bills.length ? (
          <ul className="grid gap-3">
            {bills.map((r) => {
              const category = r.categoryId ? byId.get(r.categoryId) : undefined;
              return (
                <li key={r.id} className="flex items-center gap-3">
                  <span className={cn(chip, "bg-mint text-mint-foreground")}>{category ? <Icon name={category.icon} size={19} /> : <CalendarClock className="size-[19px]" aria-hidden />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.note || category?.name || "Repeating payment"}</span>
                    <span className={cn("block text-xs", r.nextDate < today ? "font-medium text-negative" : "text-muted-foreground")}>{when(r.nextDate)}</span>
                  </span>
                  <span className="amount shrink-0 text-sm font-semibold">{money(r.amount)}</span>
                </li>
              );
            })}
          </ul>
        ) : <p className="py-8 text-center text-sm text-muted-foreground">Add your rent, phone or subscriptions and they will show here before they are due.</p>}
      </Panel>
    </div>
  );
}
