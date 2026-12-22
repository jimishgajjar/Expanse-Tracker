"use client";

import { useMemo, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { ChevronDown } from "lucide-react";
import { useFormat } from "./settings-provider";
import { safeToSpend } from "@/lib/safe-to-spend";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AccountDTO, RecurringDTO } from "@/lib/queries";

export function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const range = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / range) * 28}`);
  const zero = 30 - ((0 - min) / range) * 28;
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-14 w-full" aria-hidden>
      <line x1="0" x2="100" y1={zero} y2={zero} stroke="currentColor" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />
      <polygon points={`0,${zero} ${points.join(" ")} 100,${zero}`} fill="currentColor" fillOpacity="0.14" />
      <polyline points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}


/** One line on the money board: what it is on the left, how much on the right. */
function Row({ label, note, value, tone }: { label: string; note?: ReactNode; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="min-w-0 text-base font-medium">
        {label}
        {note && <span className="block text-sm font-normal text-muted-foreground">{note}</span>}
      </dt>
      <dd className={cn("amount shrink-0 text-xl font-bold", tone)}>{value}</dd>
    </div>
  );
}

/**
 * The top of Overview. The sign board answers "what can we spend?"; the board beside it
 * has the period's figures. Households with no everyday account see their balance instead.
 */
export function SummaryCards({
  accounts,
  recurring,
  totalBalance,
  income,
  expense,
  net,
  rangeLabel,
  comparison,
}: {
  accounts: AccountDTO[];
  recurring: RecurringDTO[];
  totalBalance: number;
  income: number;
  expense: number;
  net: number;
  rangeLabel: string;
  comparison?: { prevIncome: number; prevExpense: number } | null;
}) {
  const { money, signedMoney, balanceMoney } = useFormat();
  const safe = useMemo(() => safeToSpend(accounts, recurring, todayISO()), [accounts, recurring]);
  const everyday = accounts.some((a) => ["bank", "cash", "wallet"].includes(a.type) && !a.archived);
  const across = `Across ${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}, all dates`;

  const versus = (current: number, previous?: number) => {
    if (!previous) return "Nothing earlier to compare";
    const change = Math.round(((current - previous) / Math.abs(previous)) * 100);
    return change === 0 ? "Same as the period before" : `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than the period before`;
  };
  const kept = income > 0 ? Math.round((net / income) * 100) : null;
  const leftNote = kept === null ? "No income recorded in this period"
    : kept >= 0 ? `You kept ${kept}% of what came in` : "You spent more than came in";

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section aria-label={everyday ? "Safe to spend" : "Total balance"} className="sign-board flex flex-col justify-between gap-6 p-5 sm:p-8">
        {everyday ? (
          <>
            <div>
              <h2 className="text-lg font-semibold">
                Safe to spend until {safe.basis === "income" ? `payday, ${format(parseISO(safe.payday), "EEE d MMM")}` : "the end of the month"}
              </h2>
              <p className={cn("display-figure mt-3 text-[clamp(2.5rem,5.2vw,4.25rem)] [overflow-wrap:anywhere]", safe.safe < 0 && "text-[#ffb4ab]")}>{money(safe.safe)}</p>
              <p className="mt-3 text-lg font-semibold text-signal">
                {safe.safe < 0
                  ? "That's more than you have. Move money in or hold off on spending."
                  : `About ${money(safe.perDay)} a day for ${safe.days} ${safe.days === 1 ? "day" : "days"}`}
              </p>
            </div>
            <details className="disclosure border-t border-white/20">
              <summary>How this is worked out <ChevronDown className="size-5" aria-hidden /></summary>
              <dl className="grid gap-2 pb-1 text-base">
                <div className="flex justify-between gap-4"><dt className="sign-note">In your everyday accounts</dt><dd className="amount font-semibold">{money(safe.available)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="sign-note">{safe.billCount} {safe.billCount === 1 ? "bill" : "bills"} due before then</dt><dd className="amount font-semibold">−{money(safe.bills)}</dd></div>
                {safe.cards > 0 && <div className="flex justify-between gap-4"><dt className="sign-note">Owed on credit cards</dt><dd className="amount font-semibold">−{money(safe.cards)}</dd></div>}
              </dl>
              {safe.basis === "month-end" && <p className="sign-note pt-2 text-sm">Add your pay as recurring income to count to your real payday.</p>}
            </details>
          </>
        ) : (
          <div>
            <h2 className="text-lg font-semibold">Total balance</h2>
            <p className="display-figure mt-3 text-[clamp(2.5rem,5.2vw,4.25rem)] [overflow-wrap:anywhere]">{balanceMoney(totalBalance)}</p>
            <p className="sign-note mt-3 text-base">{across}</p>
          </div>
        )}
      </section>

      <section aria-label="Financial summary" className="dashboard-panel px-5 py-4 sm:px-6">
        <h2 className="text-lg font-bold">{rangeLabel}</h2>
        <dl className="sign-rows mt-1">
          <Row label="Came in" note={versus(income, comparison?.prevIncome)} value={money(income)} tone={income > 0 ? "text-positive" : undefined} />
          <Row label="Went out" note={versus(expense, comparison?.prevExpense)} value={money(expense)} />
          <Row label="Left over" note={leftNote} value={signedMoney(net)} tone={net < 0 ? "text-negative" : "text-positive"} />
          {everyday && <Row label="Total balance" note={across} value={balanceMoney(totalBalance)} tone={totalBalance < 0 ? "text-negative" : undefined} />}
        </dl>
      </section>
    </div>
  );
}
