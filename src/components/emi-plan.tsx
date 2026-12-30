"use client";

import { useEffect, useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { Input } from "@/components/ui/input";
import { useFormat } from "./settings-provider";
import { findPastPayments } from "@/lib/actions";
import type { EmiPlan } from "@/lib/emi";
import type { PastPayments } from "@/lib/emi-history";

const day = (iso: string) => format(parseISO(iso), "d MMM yyyy");
const payments = (n: number) => `${n} ${n === 1 ? "payment" : "payments"}`;

/** Everything about one instalment plan: how far it is, what is paid, what is left and what the interest costs. */
export function EmiProgress({ plan, name }: { plan: EmiPlan; name: string }) {
  const { money } = useFormat();
  return (
    <div className="mt-3 space-y-3">
      <div>
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="font-medium">{plan.left ? `${plan.paid} of ${plan.count} paid` : `All ${plan.count} paid`}</span>
          <span className="text-muted-foreground">{plan.left ? `${plan.left} left` : "Finished"}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${name}, instalments paid`} aria-valuemin={0} aria-valuemax={plan.count} aria-valuenow={plan.paid}>
          <div className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out-quart" style={{ width: `${plan.percent}%` }} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Figure label="Paid so far">{money(plan.paidAmount)}</Figure>
        <Figure label="Left to pay">{money(plan.leftAmount)}</Figure>
        <Figure label="Total">{money(plan.total)}</Figure>
        <Figure label="Last payment">{plan.lastDate ? day(plan.lastDate) : "Done"}</Figure>
      </dl>
      {plan.interest !== null && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {plan.interest === 0
            ? plan.principal! - plan.total > plan.count * 0.01
              ? `The payments add up to ${money(plan.principal! - plan.total)} less than the ${money(plan.principal!)} amount. Check the amount and the number of payments.`
              : `No interest on the ${money(plan.principal!)} amount.`
            : `${money(plan.principal!)} amount plus ${money(plan.interest)} interest, about ${plan.rate}% a year.${plan.interestLeft ? ` ${money(plan.interestLeft)} of what is left is interest.` : ""}`}
        </p>
      )}
    </div>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="amount mt-0.5 text-sm font-semibold break-words">{children}</dd>
    </div>
  );
}

export type EmiFields = { principal: string; rate: string; count: string; paid: string };

/** The questions an instalment plan needs, with the answers worked out as they are typed. */
export function EmiFieldset({ fields: f, set, unit, calculated, amount, onAmount, plan, find }: {
  fields: EmiFields; set: (patch: Partial<EmiFields>) => void; unit: string;
  /** The payment worked out from the amount, interest and months. */
  calculated: number | null; amount: string; onAmount: (value: string) => void;
  plan: EmiPlan | null; find: { accountId: string; amount: number; note: string; before: string };
}) {
  const { money } = useFormat();
  const key = JSON.stringify(find);
  const [found, setFound] = useState<{ key: string; past: PastPayments | null } | null>(null);
  useEffect(() => {
    let live = true;
    const wait = setTimeout(() => {
      findPastPayments(JSON.parse(key)).then((past) => { if (live) setFound({ key, past }); }).catch(() => {});
    }, 500);
    return () => { live = false; clearTimeout(wait); };
  }, [key]);
  const past = found?.key === key ? found.past : null;
  const differs = calculated !== null && Number(amount) > 0 && Math.abs(calculated - Number(amount)) >= 0.01;
  return (
    <fieldset className="space-y-3 rounded-xl border p-3">
      <legend className="px-1 text-sm font-medium">Instalment plan</legend>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <Labelled label="Amount financed">
          <Input type="number" inputMode="decimal" min="0.01" step="0.01" value={f.principal} onChange={(e) => set({ principal: e.target.value })} placeholder="Price or loan" />
        </Labelled>
        <Labelled label="Interest, % a year">
          <Input type="number" inputMode="decimal" min="0" max="100" step="0.001" value={f.rate} onChange={(e) => set({ rate: e.target.value })} placeholder="0 if none" />
        </Labelled>
        <Labelled label={`How many ${unit}s`}>
          <Input type="number" inputMode="numeric" min="1" max="1000" step="1" required value={f.count} onChange={(e) => set({ count: e.target.value })} placeholder="For example 24" />
        </Labelled>
        <Labelled label="Already paid">
          <Input type="number" inputMode="numeric" min="0" max={f.count || undefined} step="1" value={f.paid} onChange={(e) => set({ paid: e.target.value })} placeholder="0" />
        </Labelled>
      </div>
      {past && String(past.count) !== f.paid && (
        <p className="text-xs text-muted-foreground">
          {past.count === 1 ? `1 payment like this is in your activity, on ${day(past.first)}.` : `${past.count} payments like this are in your activity, from ${day(past.first)} to ${day(past.last)}.`}{" "}
          <button type="button" className="text-link min-h-11 sm:min-h-0" onClick={() => set({ paid: String(past.count) })}>Use {past.count}</button>
        </p>
      )}
      <Labelled label={`Payment each ${unit}`}>
        <Input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => onAmount(e.target.value)} placeholder="Worked out for you" />
      </Labelled>
      {differs && (
        <p className="text-xs text-muted-foreground">
          The amount, interest and {unit}s work out to {money(calculated)}. Keep what your bill says, or{" "}
          <button type="button" className="text-link min-h-11 sm:min-h-0" onClick={() => onAmount(calculated.toFixed(2))}>use {money(calculated)}</button>
        </p>
      )}
      {plan && (
        <div className="rounded-lg bg-muted/60 p-3 text-xs leading-relaxed" aria-live="polite">
          <p className="font-medium">{plan.left ? `${money(plan.leftAmount)} left in ${payments(plan.left)}, the last on ${day(plan.lastDate!)}` : "Everything is paid"}</p>
          <p className="text-muted-foreground">{money(plan.paidAmount)} paid of {money(plan.total)}{plan.interest ? `, which includes ${money(plan.interest)} interest` : ""}</p>
        </div>
      )}
    </fieldset>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 content-start gap-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>;
}
