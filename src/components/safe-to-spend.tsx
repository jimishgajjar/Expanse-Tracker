"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useFormat } from "./settings-provider";
import { safeToSpend } from "@/lib/safe-to-spend";
import { commitmentTotals } from "@/lib/commitments";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AccountDTO, RecurringDTO } from "@/lib/queries";

const day = (iso: string) => format(parseISO(iso), "EEE d MMM");

/** One number for the days until payday, inside the green balance panel: everyday money minus card debt and the bills due before then. */
export function SafeToSpendLine({ accounts, recurring }: { accounts: AccountDTO[]; recurring: RecurringDTO[] }) {
  const { money } = useFormat();
  const r = useMemo(() => safeToSpend(accounts, recurring, todayISO()), [accounts, recurring]);
  if (!accounts.some((a) => ["bank", "cash", "wallet"].includes(a.type) && !a.archived)) return null;
  const low = r.safe < 0;
  return (
    <details className="group mt-4 border-t border-current/20 pt-3">
      <summary className="flex cursor-pointer list-none items-end justify-between gap-3 rounded focus-visible:outline-2 focus-visible:outline-current [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-xs opacity-80">{low ? "Short" : "Safe to spend"} until {r.basis === "income" ? `payday, ${day(r.payday)}` : "the end of the month"}</span>
          <span className="amount mt-0.5 block text-xl font-semibold tracking-tight">{money(Math.abs(r.safe))}</span>
          {!low && <span className="block text-xs opacity-80">about {money(r.perDay)} a day for {r.days} {r.days === 1 ? "day" : "days"}</span>}
        </span>
        <ChevronDown className="mb-0.5 size-4 shrink-0 opacity-80 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      <p className="mt-2 text-xs leading-relaxed opacity-85">
        {money(r.available)} in your everyday accounts, minus {money(r.bills)} for {r.billCount} {r.billCount === 1 ? "bill" : "bills"} due before then{r.cards > 0 && <> and {money(r.cards)} owed on credit cards</>}.
        {low && " That's more than you have: move money in or hold off on spending."}
        {r.basis === "month-end" && " Add your pay as recurring income to count to your real payday."}
      </p>
    </details>
  );
}

/** Try a new monthly cost or a one-off purchase and see what it does before committing. */
export function WhatIf({ accounts, recurring }: { accounts: AccountDTO[]; recurring: RecurringDTO[] }) {
  const { money } = useFormat();
  const [monthly, setMonthly] = useState("");
  const [oneOff, setOneOff] = useState("");
  const m = Number(monthly) || 0, o = Number(oneOff) || 0;
  const today = todayISO();
  const before = useMemo(() => safeToSpend(accounts, recurring, today), [accounts, recurring, today]);
  const after = useMemo(() => safeToSpend(accounts, recurring, today, m), [accounts, recurring, today, m]);
  const afterSafe = after.safe - o;
  const commitments = commitmentTotals(recurring, today).monthly;
  const rows = [
    { label: `Safe to spend until ${day(before.payday)}`, now: before.safe, then: afterSafe },
    { label: "Committed each month", now: commitments, then: commitments + m },
    { label: "Committed over a year", now: commitments * 12, then: (commitments + m) * 12 + o },
  ];
  return (
    <section id="what-if" className="dashboard-panel scroll-mt-4 overflow-hidden" aria-labelledby="whatif-title">
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 id="whatif-title" className="text-sm font-semibold">What if…</h2>
        <p className="text-xs text-muted-foreground">Try a new monthly cost, like a car payment, or a one-off purchase. Nothing is saved.</p>
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,16rem)_1fr] sm:p-5">
        <div className="grid content-start gap-3">
          <label className="grid gap-1.5 text-xs font-medium">New monthly cost
            <Input inputMode="decimal" type="number" min="0" step="0.01" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="For example 450" />
          </label>
          <label className="grid gap-1.5 text-xs font-medium">One-off purchase
            <Input inputMode="decimal" type="number" min="0" step="0.01" value={oneOff} onChange={(e) => setOneOff(e.target.value)} placeholder="For example 1200" />
          </label>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium" /><th className="pb-2 text-right font-medium">Now</th><th className="pb-2 text-right font-medium">With this</th></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="py-2 pr-3">{r.label}</td>
                <td className="amount py-2 text-right text-muted-foreground">{money(r.now)}</td>
                <td className={cn("amount py-2 text-right font-semibold", r.then < 0 && "text-negative")}>{money(r.then)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(m > 0 || o > 0) && (
          <p className="text-sm sm:col-span-2" aria-live="polite">
            {afterSafe < 0
              ? `You'd be ${money(-afterSafe)} short before payday. Wait until after ${day(before.payday)}, or spread the cost.`
              : `You'd still have ${money(afterSafe)} to spend before payday, about ${money(afterSafe / after.days)} a day.`}
          </p>
        )}
      </div>
    </section>
  );
}
