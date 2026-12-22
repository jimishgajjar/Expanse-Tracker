"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { MoreActions } from "./more-actions";
import { DropdownMenuItem } from "./ui/dropdown-menu";
import { owedWord } from "./card-details";
import { CardFace } from "./card-face";
import { TransactionDialog } from "./transaction-dialog";
import { useFormat } from "./settings-provider";
import { loadCards } from "@/lib/card-actions";
import { cardStatus, type CardRow } from "@/lib/cards";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AccountDTO, CategoryDTO } from "@/lib/queries";


/** The household's credit cards on Overview. Shows nothing until there is a card. */
export function OverviewCards({ accounts, categories, canEdit }: { accounts: AccountDTO[]; categories: CategoryDTO[]; canEdit: boolean }) {
  const { money } = useFormat();
  const heading = useId();
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const any = accounts.some((a) => a.type === "card" && !a.archived);

  // Accounts change after any entry or transfer, so the cards are read again with them.
  useEffect(() => {
    if (!any) return;
    let live = true;
    loadCards(todayISO())
      .then((r) => { if (!live) return; if (r.ok) { setCards(r.cards); setError(""); } else setError(r.error); })
      .catch(() => { if (live) setError("Couldn't load your cards. Check your connection and try again."); });
    return () => { live = false; };
  }, [accounts, any, version]);

  if (!any) return null;
  const today = todayISO();
  const owed = cards?.reduce((t, c) => t + Math.max(0, c.owed), 0) ?? 0;
  const live = accounts.filter((a) => !a.archived);
  return (
    <section aria-labelledby={heading} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={heading} className="text-xl font-bold">
          Credit cards{cards && <span className="amount ml-3 text-base font-medium text-muted-foreground">{money(owed)} owed</span>}
        </h2>
        <Link href="/?tab=cards" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline">Manage cards</Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}{cards && " The figures below may be out of date."}
          <Button size="sm" variant="outline" className="ml-3" onClick={() => setVersion((v) => v + 1)}>Try again</Button>
        </p>
      )}
      {!cards && !error && <p role="status" className="dashboard-panel p-4 text-sm text-muted-foreground">Loading your cards…</p>}
      {cards && (
        // The same rows as Your accounts, so the two boards line up.
        <ul className="dashboard-panel sign-rows">
          {cards.map((c) => {
            const s = cardStatus(c, today);
            const due = s.remaining === 0 ? "Last statement paid"
              : s.remaining !== null && s.due ? `${money(s.remaining)} ${s.overdue ? "was due" : "due"} ${format(parseISO(s.due), "d MMM")}`
              : s.close ? "Statement ready to enter" : "No due date set";
            return (
              <li key={c.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-hover sm:px-5">
                <Link href={`/accounts/${c.id}`} aria-label={`See activity on ${c.name}`} className="hidden w-[157px] shrink-0 rounded-[10px] sm:block"><CardFace card={c} small /></Link>
                <div className="min-w-0 flex-1 basis-40">
                  <h3 className="text-base font-semibold [overflow-wrap:anywhere]"><Link href={`/accounts/${c.id}`} className="hover:underline">{c.name}</Link></h3>
                  <p className={cn("text-sm text-muted-foreground", s.overdue && "font-semibold text-negative")}>{due}</p>
                  {s.available !== null && <p className={cn("text-sm text-muted-foreground", (s.used ?? 0) >= 80 && "text-negative")}>{money(Math.max(0, s.available))} left to use</p>}
                </div>
                <div className="text-right">
                  <p className={cn("amount text-xl font-bold", c.owed > 0 && "text-negative")}>{money(Math.abs(c.owed))}</p>
                  <p className="text-sm text-muted-foreground">{owedWord(c.owed)}</p>
                </div>
                {canEdit && (
                  <div className="flex w-full items-center justify-end gap-1 sm:w-auto">
                    <Link href={`/?tab=cards&card=${c.id}&pay=1`} aria-label={`Pay ${c.name}`} className={cn(buttonVariants({ variant: "outline" }), "flex-1 sm:flex-none")}>Pay</Link>
                    <MoreActions label={`More actions for ${c.name}`}>
                      <TransactionDialog accounts={live} categories={categories} defaultAccountId={c.id} trigger={<DropdownMenuItem closeOnClick={false} nativeButton render={<button type="button" />}><Plus />Add a purchase</DropdownMenuItem>} />
                    </MoreActions>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
