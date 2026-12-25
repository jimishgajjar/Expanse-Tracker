"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormat } from "./settings-provider";
import { ToolSection, ToolSummary } from "./tool-page";
import { loadMoneyDate, saveMoneyDate, type MoneyDate } from "@/lib/money-date";
import { todayISO } from "@/lib/dates";
import { monthlyLetter } from "@/lib/capture-actions";

const thisMonth = () => todayISO().slice(0, 7);
const shift = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};
const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

/** A monthly sit-down for the household: what changed, what needs a decision, and what you agreed. */
export function MoneyDatePage() {
  const { money, signedMoney } = useFormat();
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<MoneyDate | null>(null);
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void loadMoneyDate(month).then((d) => {
      if (!live) return;
      setFailed(false);
      setData(d);
      setNotes(d?.notes ?? "");
      setAgreed(d?.agreed ?? []);
    }).catch(() => { if (live) { setData(null); setFailed(true); } });
    return () => { live = false; };
  }, [month]);

  const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);

  function save() {
    start(async () => {
      try {
        const r = await saveMoneyDate({ month, notes, agreed });
        if (r.ok) toast.success("Saved for both of you"); else toast.error(r.error);
      } catch { toast.error("Couldn't confirm the save. Your notes are still here, so try again."); }
    });
  }
  function addAgreement(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || agreed.length >= 10) return;
    setAgreed([...agreed, text]);
    setDraft("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => setMonth(shift(month, -1))}><ChevronLeft className="size-4" /></Button>
        <h2 className="min-w-40 text-center text-base font-semibold">{label(month)}</h2>
        <Button variant="outline" size="icon-sm" aria-label="Next month" disabled={month >= thisMonth()} onClick={() => setMonth(shift(month, 1))}><ChevronRight className="size-4" /></Button>
        <p className="ml-auto text-xs text-muted-foreground">About ten minutes together, once a month.</p>
      </div>

      {!data ? <p role={failed ? "alert" : "status"} className="text-sm text-muted-foreground">{failed ? "Couldn't load this month. Check your connection and reload the page." : "Loading…"}</p> : (
        <>
          <ToolSummary items={[
            { label: "Spent", value: money(data.expense), hint: (() => { const c = change(data.soFar?.expense ?? data.expense, data.prevExpense); return c === null ? "Nothing last month to compare" : `${c > 0 ? "+" : ""}${c}% on ${data.soFar?.label ?? "last month"}`; })() },
            { label: "Came in", value: money(data.income), hint: (() => { const c = change(data.soFar?.income ?? data.income, data.prevIncome); return c === null ? "Nothing last month to compare" : `${c > 0 ? "+" : ""}${c}% on ${data.soFar?.label ?? "last month"}`; })() },
            { label: "Kept", value: signedMoney(data.income - data.expense), tone: data.income - data.expense < 0 ? "negative" : "positive", hint: data.income > 0 ? `${Math.round(((data.income - data.expense) / data.income) * 100)}% of what came in` : undefined },
          ]} />

          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="space-y-6">
              <ToolSection title="1. What changed">
                {data.soFar && data.movers.length > 0 && <p className="px-4 py-3 text-xs text-muted-foreground">This month so far, compared with {data.soFar.label}.</p>}
                {data.movers.length === 0 && <p className="px-4 py-5 text-sm text-muted-foreground">No categorised spending in these two months yet.</p>}
                {data.movers.map((m) => {
                  const diff = m.now - m.before;
                  return (
                    <div key={m.name} className="flex items-baseline justify-between gap-3 px-4 py-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{m.name}</span>
                      <span className="amount shrink-0 text-muted-foreground">{money(m.before)} to <span className="font-semibold text-foreground">{money(m.now)}</span></span>
                      <span className={`amount w-24 shrink-0 text-right font-medium ${diff > 0 ? "text-negative" : "text-positive"}`}>{diff > 0 ? "+" : "−"}{money(Math.abs(diff))}</span>
                    </div>
                  );
                })}
              </ToolSection>

              <ToolSection title="2. What needs a decision">
                {data.overBudget.map((b) => (
                  <div key={b.name} className="flex items-baseline justify-between gap-3 px-4 py-3 text-sm">
                    <span><span className="font-medium">{b.name}</span> went over its budget</span>
                    <span className="amount shrink-0 text-negative">{money(b.spent)} of {money(b.budget)}</span>
                  </div>
                ))}
                {data.uncategorised > 0 && (
                  <div className="flex items-baseline justify-between gap-3 px-4 py-3 text-sm">
                    <span>{data.uncategorised} {data.uncategorised === 1 ? "entry has" : "entries have"} no category</span>
                    <Link href="/?tab=transactions" className="text-link shrink-0 text-xs">Sort them out</Link>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-3 px-4 py-3 text-sm">
                  <span>Repeating payments, transfers and unusual charges the app spotted</span>
                  <Link href="/?tab=recurring" className="text-link shrink-0 text-xs">Review</Link>
                </div>
                {!data.overBudget.length && !data.uncategorised && <p className="px-4 py-3 text-sm text-muted-foreground">Every budget held this month.</p>}
              </ToolSection>
            </div>

            <div className="space-y-6">
              <MonthLetter key={month} month={month} />
              {data.lastAgreed.length > 0 && (
                <ToolSection title={`Last time you agreed (${label(shift(month, -1))})`}>
                  {data.lastAgreed.map((a) => <p key={a} className="px-4 py-3 text-sm">{a}</p>)}
                </ToolSection>
              )}
              <section className="rounded-[20px] border border-[var(--panel-edge)] bg-card" aria-labelledby="agreed-title">
                <h3 id="agreed-title" className="border-b border-border px-4 py-3 text-sm font-semibold">3. What we agreed</h3>
                <div className="space-y-3 p-4">
                  {agreed.length === 0 && <p className="text-sm text-muted-foreground">One or two concrete things, like &ldquo;Eating out under $300 in December&rdquo;.</p>}
                  <ul className="space-y-1.5">
                    {agreed.map((a, i) => (
                      <li key={`${a}-${i}`} className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1">{a}</span>
                        {data.canEdit && <button type="button" aria-label={`Remove ${a}`} onClick={() => setAgreed(agreed.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>}
                      </li>
                    ))}
                  </ul>
                  {data.canEdit && (
                    <form onSubmit={addAgreement} className="flex gap-2">
                      <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} placeholder="Add something you agreed" aria-label="Something you agreed" />
                      <Button type="submit" variant="outline" disabled={!draft.trim()}><Plus className="size-4" /> Add</Button>
                    </form>
                  )}
                  <label className="grid gap-1.5 text-xs font-medium">
                    Notes
                    <textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!data.canEdit} maxLength={4000} rows={5}
                      className="rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{data.updatedBy ? `Last saved by ${data.updatedBy}` : "Both of you see the same page."}</p>
                    {data.canEdit && <Button onClick={save} disabled={pending}>{pending ? "Saving…" : "Save this month"}</Button>}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The month in a few plain paragraphs, written on request. */
function MonthLetter({ month }: { month: string }) {
  const [letter, setLetter] = useState<{ text: string; byAi: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="rounded-[20px] border border-[var(--panel-edge)] bg-card" aria-labelledby="letter-title">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 id="letter-title" className="text-sm font-semibold">The month in a letter</h3>
        <Button size="sm" variant={letter ? "ghost" : "default"} disabled={pending} onClick={() => start(async () => {
          const r = await monthlyLetter(month);
          if (r.ok) setLetter({ text: r.text, byAi: r.byAi }); else toast.error(r.error);
        })}>{pending ? "Writing…" : letter ? "Write again" : "Write this month's letter"}</Button>
      </div>
      {letter ? (
        <div className="space-y-3 px-4 py-4">
          {letter.text.split(/\n\s*\n/).map((p, i) => <p key={i} className="text-sm leading-relaxed">{p}</p>)}
          <p className="text-xs text-muted-foreground">{letter.byAi ? "Written by Claude from this month's totals and category names. No individual entries or notes were sent." : "Written from this month's totals."}</p>
        </div>
      ) : (
        <p className="px-4 py-4 text-sm text-muted-foreground">A short note on what changed this month and one thing to try next month.</p>
      )}
    </section>
  );
}

