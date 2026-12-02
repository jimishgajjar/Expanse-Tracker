"use client";

import { format, parseISO } from "date-fns";
import { useFormat } from "./settings-provider";
import type { CardRow, cardStatus } from "@/lib/cards";
import { cn } from "@/lib/utils";

type Status = ReturnType<typeof cardStatus>;
const day = (iso: string) => format(parseISO(iso), "d MMM");

export const owedWord = (owed: number) => (owed > 0 ? "owed" : owed < 0 ? "in credit" : "nothing owed");

/** What is left to pay from the last statement, and by when. */
export function CardDue({ card: c, status: s }: { card: CardRow; status: Status }) {
  const { money } = useFormat();
  return (
    <p className={cn("text-xs", s.overdue ? "font-medium text-negative" : "text-muted-foreground")}>
      {s.remaining === null
        ? c.statementDay ? `Next statement closes on day ${c.statementDay}. Enter your last bill to see what is due.` : "Add a statement day and due day to see what is due."
        : s.remaining === 0 ? `Statement of ${day(s.close!)} is paid`
        : `${money(s.remaining)} left from the ${day(s.close!)} statement${s.due ? `, ${s.overdue ? "was due" : "due"} ${day(s.due)}` : ""}`}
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
      <p className="mt-1 text-xs text-muted-foreground">{s.used}% of {money(c.limit!)} used, {money(Math.max(0, s.available!))} available</p>
    </div>
  );
}
