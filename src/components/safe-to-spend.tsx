"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Input } from "@/components/ui/input";
import { useFormat } from "./settings-provider";
import { safeToSpend } from "@/lib/safe-to-spend";
import { commitmentTotals } from "@/lib/commitments";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AccountDTO, RecurringDTO } from "@/lib/queries";

const day = (iso: string) => format(parseISO(iso), "EEE d MMM");

/** One number for the days until payday: everyday money minus card debt and the bills due before then. */
export function SafeToSpendStrip({ accounts, recurring }: { accounts: AccountDTO[]; recurring: RecurringDTO[] }) {
  const { money } = useFormat();
  const r = useMemo(() => safeToSpend(accounts, recurring, todayISO()), [accounts, recurring]);
  if (!accounts.some((a) => ["bank", "cash", "wallet"].includes(a.type) && !a.archived)) return null;
  const low = r.safe < 0;
  return (
    <section aria-label="Safe to spend" className="dashboard-panel flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 sm:px-5">
      <div>
        <p className="text-xs text-muted-foreground">Safe to spend until {r.basis === "income" ? `payday, ${day(r.payday)}` : `the end of the month`}</p>
        <p className={cn("amount text-xl font-semibold tracking-tight", low ? "text-negative" : "text-foreground")}>
          {money(r.safe)}
          {!low && <span className="ml-2 text-sm font-normal text-muted-foreground">about {money(r.perDay)} a day for {r.days} {r.days === 1 ? "day" : "days"}</span>}
        </p>
      </div>
      <p className="min-w-56 flex-1 text-xs leading-relaxed text-muted-foreground">
        {money(r.available)} in your everyday accounts, minus {money(r.bills)} for {r.billCount} {r.billCount === 1 ? "bill" : "bills"} due before then{r.cards > 0 && <> and {money(r.cards)} owed on credit cards</>}.
        {low && " That's more than you have: move money in or hold off on spending."}
        {r.basis === "month-end" && " Add your pay as recurring income to count to your real payday."}
      </p>
    </section>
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
