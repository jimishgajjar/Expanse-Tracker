"use client";

import { format, parseISO } from "date-fns";
import { useFormat } from "./settings-provider";
import type { CardRow, cardStatus } from "@/lib/cards";
import { cn } from "@/lib/utils";

type Status = ReturnType<typeof cardStatus>;
const day = (iso: string) => format(parseISO(iso), "d MMM");

export const owedWord = (owed: number) => (owed > 0 ? "owed" : owed < 0 ? "in credit" : "nothing owed");

/** What is left to pay from the last bill, and by when. */
export function CardDue({ card: c, status: s }: { card: CardRow; status: Status }) {
  const { money } = useFormat();
  const left = s.remaining ?? 0;
  if (s.remaining === null) return <p className="text-xs text-muted-foreground">{!c.statementDay ? "No bill dates yet" : `Bill of ${day(s.close!)} not entered`}</p>;
  if (left === 0) return <p className="text-xs text-positive">Bill of {day(s.close!)} is paid</p>;
  return (
    <p className={cn("text-xs", s.overdue ? "font-medium text-negative" : "text-muted-foreground")}>
      <span className="amount font-medium text-foreground">{money(left)}</span>{s.due ? ` ${s.overdue ? "was due" : "due"} ${day(s.due)}` : ` left from the ${day(s.close!)} bill`}
    </p>
  );
}

/** The bill's minimum payment, what carrying the balance would cost, and cashback earned. Each shows only when known. */
export function CardExtras({ card: c, status: s }: { card: CardRow; status: Status }) {
  const { money } = useFormat();
  if (s.minimum === null && s.interest === null && !s.cashback) return null;
  return (
    <ul className="space-y-0.5 text-xs text-muted-foreground">
      {s.minimum !== null && <li>Minimum payment {money(s.minimum)}. Paying only this leaves the rest to build interest.</li>}
      {s.interest !== null && <li>Not paying the full amount by the due date costs about {money(s.interest)} a month in interest at {c.apr}%.</li>}
      {!!s.cashback && <li>About {money(s.cashback)} cashback on purchases since the last statement.</li>}
    </ul>
  );
}

export function CardLimit({ card: c, status: s }: { card: CardRow; status: Status }) {
  const { money } = useFormat();
  if (s.used === null) return null;
  return (
    <div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${c.name} limit used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, s.used)}>
        <div className={cn("h-full rounded-full", s.used >= 80 ? "bg-negative" : "bg-brand")} style={{ width: `${Math.min(100, s.used)}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{s.used}% used, {money(Math.max(0, s.available!))} left</p>
    </div>
  );
}
