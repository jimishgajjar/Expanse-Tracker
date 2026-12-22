"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { CreditCard, Minus } from "lucide-react";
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

// The same quick-action buttons as the account tiles.
const action = "flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold transition-transform active:scale-95 motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-2 sm:min-h-8";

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
        <h2 id={heading} className="text-base font-semibold tracking-tight">
          Credit cards{cards && <span className="amount ml-2 font-normal text-muted-foreground">{money(owed)} owed</span>}
        </h2>
        <Link href="/?tab=cards" className="text-sm font-medium text-brand hover:underline">Manage and pay</Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}{cards && " The figures below may be out of date."}
          <Button size="sm" variant="outline" className="ml-3" onClick={() => setVersion((v) => v + 1)}>Try again</Button>
        </p>
      )}
      {!cards && !error && <p role="status" className="dashboard-panel p-4 text-sm text-muted-foreground">Loading your cards…</p>}
      {cards && (
        // The same grid and tile as Your accounts above, so the two rows line up.
        <ul className="swipe-row sm:grid sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {cards.map((c) => {
            const s = cardStatus(c, today);
            return (
              <li key={c.id} className="flex min-w-0 flex-col justify-between rounded-[20px] border border-[var(--panel-edge)] bg-card p-4 transition-colors hover:border-brand/40">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-4">
                  <Link href={`/accounts/${c.id}`} aria-label={`See activity on ${c.name}`} className="block w-[157px] max-w-full shrink-0 rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <CardFace card={c} small />
                  </Link>
                  <div className="min-w-28 flex-1 sm:min-w-32">
                    <p className="text-[11px] text-muted-foreground first-letter:uppercase">{owedWord(c.owed)}</p>
                    <p className={cn("amount mt-0.5 break-words text-xl font-semibold tracking-tight", c.owed > 0 ? "text-negative" : "text-foreground")}>{money(Math.abs(c.owed))}</p>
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
                </div>
                {canEdit && (
                  <div className="mt-3 grid grid-cols-2 gap-1 border-t border-border/60 pt-2">
                    <Link href={`/?tab=cards&card=${c.id}&pay=1`} aria-label={`Pay ${c.name}`} className={cn(action, "text-brand hover:bg-brand/10 focus-visible:outline-brand")}><CreditCard className="size-3" /> Pay</Link>
                    <TransactionDialog accounts={live} categories={categories} defaultAccountId={c.id} trigger={<button type="button" aria-label={`Add a purchase on ${c.name}`} className={cn(action, "text-negative hover:bg-negative/10 focus-visible:outline-negative")}><Minus className="size-3" /> Purchase</button>} />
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
