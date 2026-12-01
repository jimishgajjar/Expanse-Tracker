"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { owedWord } from "./card-details";
import { CardFace } from "./card-face";
import { TransactionDialog } from "./transaction-dialog";
import { useFormat } from "./settings-provider";
import { loadCards } from "@/lib/card-actions";
import { cardStatus, type CardRow } from "@/lib/cards";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AccountDTO, CategoryDTO } from "@/lib/queries";

const action = "flex min-h-11 cursor-pointer items-center justify-center text-xs font-semibold text-brand transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:min-h-10";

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
        <h2 id={heading} className="text-sm font-semibold tracking-tight">
          Credit cards{cards && <span className="amount ml-2 font-normal text-muted-foreground">{money(owed)} owed</span>}
        </h2>
        <Link href="/?tab=cards" className="text-xs font-medium text-brand hover:underline">Manage and pay cards</Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}{cards && " The figures below may be out of date."}
          <Button size="sm" variant="outline" className="ml-3" onClick={() => setVersion((v) => v + 1)}>Try again</Button>
        </p>
      )}
      {!cards && !error && <p role="status" className="dashboard-panel p-4 text-sm text-muted-foreground">Loading your cards…</p>}
      {cards && (
        // On a phone the cards slide sideways like cards in a wallet; wider screens show a grid.
        <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] sm:overflow-visible sm:px-0">
          {cards.map((c) => {
            const s = cardStatus(c, today);
            return (
              <li key={c.id} className={`dashboard-panel flex shrink-0 snap-start flex-col overflow-hidden sm:w-auto ${cards.length > 1 ? "w-60" : "w-full"}`}>
                <Link href={`/?tab=cards&card=${c.id}`} aria-label={`Open ${c.name}`} className="m-2.5 mb-0 block rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  <CardFace card={c} small />
                </Link>
                <div className="flex flex-1 flex-col px-3.5 pt-3 pb-2.5">
                  <p className="amount text-lg leading-tight font-semibold">
                    {money(Math.abs(c.owed))}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">{owedWord(c.owed)}</span>
                  </p>
                  {/* The same two lines on every card, so the tiles line up. */}
                  <dl className="mt-2 space-y-1 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{s.remaining && s.due ? `${s.overdue ? "Was due" : "Due"} ${format(parseISO(s.due), "d MMM")}` : s.remaining === 0 ? "Last statement" : "Due"}</dt>
                      <dd className={cn("amount font-medium", s.overdue && "text-negative", s.remaining === null && "font-normal text-muted-foreground")}>{s.remaining === null ? (s.close ? "Enter bill" : "Not set") : s.remaining === 0 ? "Paid" : money(s.remaining)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Available</dt>
                      <dd className={cn("amount font-medium", (s.used ?? 0) >= 80 && "text-negative", s.available === null && "font-normal text-muted-foreground")}>{s.available === null ? "Not set" : money(Math.max(0, s.available))}</dd>
                    </div>
                  </dl>
                </div>
                {canEdit && (
                  <div className="grid grid-cols-2 divide-x divide-border border-t border-border">
                    <Link href={`/?tab=cards&card=${c.id}&pay=1`} aria-label={`Pay ${c.name}`} className={action}>Pay</Link>
                    <TransactionDialog accounts={live} categories={categories} defaultAccountId={c.id} trigger={<button type="button" aria-label={`Add a purchase on ${c.name}`} className={action}>Purchase</button>} />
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
