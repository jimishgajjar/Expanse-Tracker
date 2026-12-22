"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Archive, ArchiveRestore, History, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DateField } from "@/components/date-field";
import { CardDue, CardExtras, CardLimit, owedWord } from "./card-details";
import { CardFace } from "./card-face";
import { MoreActions } from "./more-actions";
import { DropdownMenuItem, DropdownMenuSeparator } from "./ui/dropdown-menu";
import { FormError } from "./form-error";
import { ManagerPage, PanelCreate } from "./manager-panel";
import { ToolEmpty, ToolPage, ToolSection, ToolSummary } from "./tool-page";
import { TransactionDialog } from "./transaction-dialog";
import { useFormat, useSettings } from "./settings-provider";
import { addCard, editCard, enterStatement, loadCards, recordCardPayment } from "@/lib/card-actions";
import { deleteAccount, setAccountArchived } from "@/lib/actions";
import { cardStatus, type CardRow } from "@/lib/cards";
import { bankNames, cardExample, NETWORKS } from "@/lib/card-look";
import { todayISO } from "@/lib/dates";
import type { AccountDTO, CategoryDTO } from "@/lib/queries";

const day = (iso: string) => format(parseISO(iso), "d MMM");
const optional = (s: string) => (s.trim() ? Number(s) : null);
type Reply = { ok: true } | { ok: false; error: string };

/** Every credit card: what is owed, when it is due, and paying it. */
export function CardsPage({ accounts, archived, categories, canEdit }: { accounts: AccountDTO[]; archived: AccountDTO[]; categories: CategoryDTO[]; canEdit: boolean }) {
  const { money } = useFormat();
  const router = useRouter();
  const [data, setData] = useState<{ cards: CardRow[]; imports: boolean } | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const today = todayISO();

  // Accounts change after any entry or transfer, so the cards are read again with them.
  useEffect(() => {
    let live = true;
    loadCards(todayISO())
      .then((r) => { if (!live) return; if (r.ok) { setData({ cards: r.cards, imports: r.imports }); setError(""); } else setError(r.error); })
      .catch(() => { if (live) setError("Couldn't load your cards. Check your connection and try again."); });
    return () => { live = false; };
  }, [accounts, version]);
  const changed = () => {
    setVersion((v) => v + 1);
    window.dispatchEvent(new Event("ledger-changed"));
    router.refresh();
  };
  const { manage } = useManage(changed);

  if (!data) return (
    <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground" role={error ? "alert" : "status"}>
      {error || "Loading your cards…"}
      {error && <Button size="sm" variant="outline" className="ml-3" onClick={() => setVersion((v) => v + 1)}>Try again</Button>}
    </div>
  );

  const { cards, imports } = data;
  const status = cards.map((c) => ({ c, s: cardStatus(c, today) }));
  const owed = cards.reduce((t, c) => t + Math.max(0, c.owed), 0);
  const waiting = status.filter(({ s }) => (s.remaining ?? 0) > 0);
  const next = waiting.filter(({ s }) => s.due).sort((a, b) => a.s.due!.localeCompare(b.s.due!))[0];
  const limits = cards.filter((c) => c.limit !== null);
  const limit = limits.reduce((t, c) => t + c.limit!, 0);
  const used = limits.reduce((t, c) => t + Math.max(0, c.owed), 0);
  const fromAccounts = accounts.filter((a) => a.type !== "card" && a.type !== "investment");

  return (
    <ManagerPage>
      <div className="manager-panel manager-panel-body manager-page min-w-0">
        {error && <p role="alert" className="mb-3 text-sm text-negative">{error} The figures below may be out of date.</p>}
        <ToolPage
          summary={cards.length > 0 && (
            <ToolSummary items={[
              { label: "Owed on all cards", value: money(owed), hint: `Across ${cards.length} ${cards.length === 1 ? "card" : "cards"}`, tone: owed > 0 ? "negative" : undefined },
              { label: "Next payment", value: next ? money(next.s.remaining!) : "None due", hint: next ? `${next.c.name}, ${next.s.overdue ? "was due" : "due"} ${day(next.s.due!)}` : "From your statements" },
              { label: "Limit used", value: limit > 0 ? `${Math.round((used / limit) * 100)}%` : "Not set", hint: limit > 0 ? `${money(used)} of ${money(limit)}` : "Add a limit to a card" },
            ]} />
          )}
          main={cards.length === 0 ? (
            <ToolEmpty title="No credit cards yet">
              {canEdit ? "Add each card you use and what you owe on it now. Purchases then count on the day you make them, and paying the bill is never counted as spending twice." : "Someone who can edit this tracker can add cards here."}
            </ToolEmpty>
          ) : (
            <ToolSection title={`Cards (${cards.length})`}>
              {cards.map((c) => <Card key={c.id} card={c} today={today} canEdit={canEdit} from={fromAccounts} accounts={accounts} categories={categories} onChange={changed} />)}
            </ToolSection>
          )}
          after={archived.length > 0 && (
            <ToolSection title={`Archived cards (${archived.length})`}>
              {archived.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                  <Link href={`/accounts/${a.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{a.name}</Link>
                  <span className="amount text-sm text-muted-foreground">{money(Math.abs(a.balance))} {owedWord(-a.balance)}</span>
                  {canEdit && <Button size="sm" variant="outline" onClick={() => manage(setAccountArchived(a.id, false), "Card restored")}><ArchiveRestore className="size-3.5" /> Restore</Button>}
                </div>
              ))}
            </ToolSection>
          )}
          aside={canEdit && <>
            <PanelCreate title="Add a card" defaultOpen={cards.length === 0}><AddCard onDone={changed} /></PanelCreate>
            {cards.length > 0 && (
              <p className="rounded-xl border border-border p-4 text-xs leading-relaxed text-muted-foreground">
                You&apos;re reminded to enter each new bill the day after the statement day, then 3 days before it is due, on the due day, and once if it is late. This needs the card&apos;s statement day, and <Link href="/?tab=settings" className="text-link">Upcoming bills, card payments and income</Link> turned on in Settings.
              </p>
            )}
            {cards.length > 0 && (
              <p className="rounded-xl border border-border p-4 text-xs leading-relaxed text-muted-foreground">
                Does your bank email you about purchases, payments and new bills? <Link href="/email-inbox" className="text-link">Read card emails from Gmail</Link> and approve each one, instead of typing it in.
              </p>
            )}
            {imports && cards.length > 0 && (
              <p className="rounded-xl border border-border p-4 text-xs leading-relaxed text-muted-foreground">
                Missed a few purchases? <Link href="/imports" className="text-link">Import a card statement</Link> and tick the credit card option. Skip the rows that are your own bill payments.
              </p>
            )}
          </>}
        />
      </div>
    </ManagerPage>
  );
}

function Card({ card: c, today, canEdit, from, accounts, categories, onChange }: {
  card: CardRow; today: string; canEdit: boolean; from: AccountDTO[]; accounts: AccountDTO[]; categories: CategoryDTO[]; onChange: () => void;
}) {
  const { money } = useFormat();
  // "Pay" on Overview opens this card with its payment form ready.
  const params = useSearchParams();
  const asked = params.get("card") === c.id;
  const [panel, setPanel] = useState<"pay" | "statement" | "edit" | null>(asked && canEdit ? (params.get("pay") ? "pay" : params.get("bill") ? "statement" : null) : null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (asked) ref.current?.scrollIntoView({ block: "center" }); }, [asked]);
  const { manage } = useManage(onChange);
  const s = cardStatus(c, today);
  const toggle = (p: "pay" | "statement" | "edit") => setPanel((now) => (now === p ? null : p));
  const done = () => { setPanel(null); onChange(); };
  const activity = `/accounts/${c.id}`;
  return (
    <article ref={ref} className="space-y-4 px-4 py-5 sm:px-5" aria-label={c.name}>
      <div className="grid gap-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-5">
      {/* Selecting a card opens its purchases and payments, the same page other accounts open. */}
      <Link href={activity} aria-label={`See activity on ${c.name}`} className="block max-w-80 self-start rounded-[14px] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <CardFace card={c} />
      </Link>
      <div className="min-w-0 space-y-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold"><Link href={activity} className="hover:underline">{c.name}</Link></h3>
          <CardDue card={c} status={s} />
        </div>
        <div className="shrink-0 text-right">
          <p className="amount text-base font-semibold">{money(Math.abs(c.owed))}</p>
          <p className="text-xs text-muted-foreground">{owedWord(c.owed)}</p>
        </div>
        {canEdit && <MoreActions label={`More actions for ${c.name}`}>
            <DropdownMenuItem onClick={() => manage(setAccountArchived(c.id, true), "Card archived")}><Archive /> Archive card</DropdownMenuItem>
            <DropdownMenuSeparator />
            <ConfirmDialog
              trigger={<DropdownMenuItem variant="destructive" closeOnClick={false} nativeButton render={<button type="button" />}><Trash2 /> Delete card</DropdownMenuItem>}
              title={`Delete "${c.name}"?`}
              description="Every purchase and payment on this card will be deleted too. This can't be undone. Archive it instead to keep the history."
              onConfirm={() => manage(deleteAccount(c.id), "Card deleted")}
            />
        </MoreActions>}
      </div>
      <CardLimit card={c} status={s} />
      {s.difference !== null && s.difference !== 0 && (
        <p className="rounded-lg bg-muted/60 p-2.5 text-xs">
          Your {day(s.close!)} statement is {money(Math.abs(s.difference))} {s.difference > 0 ? "more" : "less"} than what is recorded here.{" "}
          {s.difference > 0 ? "Some purchases, interest or fees may be missing." : "A purchase may be recorded twice, or a payment or refund is missing."}
        </p>
      )}
      <CardExtras card={c} status={s} />
      {s.difference === 0 && <p className="text-xs text-positive">Matches your {day(s.close!)} statement.</p>}
      <div className="flex flex-wrap items-center gap-2 [&_button]:!h-11 sm:[&_button]:!h-9">
        {canEdit && <>
          <Button size="sm" variant="outline" aria-expanded={panel === "pay"} onClick={() => toggle("pay")}>Pay card</Button>
          <TransactionDialog accounts={accounts} categories={categories} defaultAccountId={c.id} trigger={<Button size="sm" variant="outline"><Plus className="size-3.5" /> Purchase</Button>} />
          {s.close && <Button size="sm" variant="outline" aria-expanded={panel === "statement"} onClick={() => toggle("statement")}>Enter bill</Button>}
          <Button size="sm" variant="ghost" aria-expanded={panel === "edit"} onClick={() => toggle("edit")}>Edit</Button>
        </>}
        <Link href={activity} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand sm:h-9"><History className="size-3.5" /> Activity</Link>
      </div>
      </div>
      </div>
      {panel === "pay" && <Pay card={c} due={s.remaining} from={from} today={today} onDone={done} />}
      {panel === "statement" && s.close && <Statement card={c} close={s.close} due={s.due} onDone={done} />}
      {panel === "edit" && <EditCard card={c} onDone={done} />}
    </article>
  );
}

/** Archive, restore or delete a card, and say how it went. */
function useManage(onDone: () => void) {
  const manage = async (work: Promise<Reply | { ok: true }>, message: string) => {
    try {
      const r = await work;
      if (r.ok) { toast.success(message); onDone(); } else toast.error(r.error);
    } catch { toast.error("Couldn't confirm that. Check your connection and try again."); }
  };
  return { manage };
}

/** Runs a save, keeps the form when it fails, and says why. */
function useSave() {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const save = (work: () => Promise<Reply>, message: string, onDone: () => void) => {
    setError("");
    start(async () => {
      try {
        const r = await work();
        if (r.ok) { toast.success(message); onDone(); } else setError(r.error);
      } catch { setError("Couldn't confirm the save. Try again: it won't be recorded twice."); }
    });
  };
  return { error, pending, save };
}

function Pay({ card, due, from, today, onDone }: { card: CardRow; due: number | null; from: AccountDTO[]; today: string; onDone: () => void }) {
  const { money, balanceMoney } = useFormat();
  const { error, pending, save } = useSave();
  const [amount, setAmount] = useState(() => { const n = due || Math.max(0, card.owed); return n ? n.toFixed(2) : ""; });
  const [account, setAccount] = useState(from.length === 1 ? from[0].id : "");
  const [date, setDate] = useState(today);
  // The same id goes with every retry of the same payment, so it can't be recorded twice.
  const request = useRef<{ key: string; id: string } | null>(null);
  const source = from.find((a) => a.id === account);
  function submit(e: FormEvent) {
    e.preventDefault();
    const key = JSON.stringify([amount, account, date]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    const id = request.current.id;
    save(() => recordCardPayment({ id, card: card.id, from: account, amount: Number(amount), date }), "Payment recorded as a transfer", onDone);
  }
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[1fr_1.2fr_1.3fr]">
      <label className="grid content-start gap-1.5 text-xs font-medium">Amount
        <Input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="grid content-start gap-1.5 text-xs font-medium">Paid from
        <select required value={account} onChange={(e) => setAccount(e.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm">
          <option value="">Choose account</option>
          {from.map((a) => <option key={a.id} value={a.id}>{a.name} ({balanceMoney(a.balance)})</option>)}
        </select>
      </label>
      <div className="grid content-start gap-1.5 text-xs font-medium">Date<DateField value={date} onChange={setDate} aria-label="Payment date" /></div>
      <p className="text-xs text-muted-foreground sm:col-span-3">
        This records a payment you made. It doesn&apos;t move real money, and it isn&apos;t counted as spending.
        {Number(amount) > Math.max(0, card.owed) && ` It is more than the ${money(Math.max(0, card.owed))} recorded as owed.`}
        {source && Number(amount) > source.balance && ` It is more than the ${balanceMoney(source.balance)} in ${source.name}.`}
      </p>
      <div className="sm:col-span-3"><FormError>{error}</FormError></div>
      <Button type="submit" size="sm" className="justify-self-start" disabled={pending || !account || !(Number(amount) > 0)}>{pending ? "Saving…" : "Record payment"}</Button>
    </form>
  );
}

function Statement({ card, close, due: usual, onDone }: { card: CardRow; close: string; due: string | null; onDone: () => void }) {
  const { error, pending, save } = useSave();
  const [amount, setAmount] = useState(card.statementDate === close && card.statementAmount !== null ? String(card.statementAmount) : "");
  const [due, setDue] = useState(usual ?? "");
  const [minimum, setMinimum] = useState(card.statementDate === close && card.statementMinimum !== null ? String(card.statementMinimum) : "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(() => enterStatement({ id: card.id, date: close, amount: Number(amount), due: due || null, minimum: optional(minimum) }), "Bill saved", onDone); }} className="space-y-3 rounded-xl border border-border p-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid content-start gap-1.5 text-xs font-medium">Total on the {day(close)} bill
          <Input type="number" inputMode="decimal" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="grid content-start gap-1.5 text-xs font-medium">Due date on the bill<DateField value={due} onChange={setDue} aria-label="Due date on the bill" /></div>
        <label className="grid content-start gap-1.5 text-xs font-medium">Minimum payment
          <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Optional" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">You&apos;re reminded before this due date. The total is compared with what is recorded here; no entry or balance changes.</p>
      <FormError>{error}</FormError>
      <Button type="submit" size="sm" disabled={pending || amount.trim() === ""}>{pending ? "Saving…" : "Save bill"}</Button>
    </form>
  );
}

const blank = { apr: "", cashbackRate: "", bank: "", network: "", holder: "", name: "", last4: "", limit: "", statementDay: "", dueDay: "" };
type Fields = typeof blank;
const payload = (f: Fields) => ({ name: f.name, bank: f.bank.trim() || null, network: f.network || null, holder: f.holder.trim() || null, apr: optional(f.apr), cashbackRate: optional(f.cashbackRate), last4: f.last4.trim() || null, limit: optional(f.limit), statementDay: optional(f.statementDay), dueDay: optional(f.dueDay), today: todayISO() });

function CardFields({ f, set, children }: { f: Fields; set: (patch: Partial<Fields>) => void; children?: ReactNode }) {
  const banks = useId();
  const { country } = useSettings();
  return (
    <>
      <CardFace card={{ ...f, last4: f.last4 || null }} />
      <label className="grid gap-1.5 text-xs font-medium">Card name
        <Input value={f.name} maxLength={60} required placeholder={cardExample(country)} onChange={(e) => set({ name: e.target.value })} />
      </label>
      {children}
      <div className="grid grid-cols-2 gap-3">
        <label className="grid content-start gap-1.5 text-xs font-medium">Bank
          <Input value={f.bank} maxLength={40} list={banks} autoComplete="off" placeholder="From the name" onChange={(e) => set({ bank: e.target.value })} />
          <datalist id={banks}>{bankNames(country).map((b) => <option key={b} value={b} />)}</datalist>
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Network
          <select value={f.network} onChange={(e) => set({ network: e.target.value })} className="h-10 min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm">
            <option value="">From the name</option>
            {Object.entries(NETWORKS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="col-span-2 grid content-start gap-1.5 text-xs font-medium">Name on card
          <Input value={f.holder} maxLength={40} autoComplete="off" placeholder="Optional" onChange={(e) => set({ holder: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Statement day
          <Input type="number" inputMode="numeric" min="1" max="31" placeholder="1 to 31" value={f.statementDay} onChange={(e) => set({ statementDay: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Due day
          <Input type="number" inputMode="numeric" min="1" max="31" placeholder="1 to 31" value={f.dueDay} onChange={(e) => set({ dueDay: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Credit limit
          <Input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="Optional" value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Last 4 digits
          <Input inputMode="numeric" autoComplete="off" maxLength={4} placeholder="Optional" value={f.last4} onChange={(e) => set({ last4: e.target.value.replace(/\D/g, "") })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Interest rate, % a year
          <Input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="Optional" value={f.apr} onChange={(e) => set({ apr: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Cashback, %
          <Input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="Optional" value={f.cashbackRate} onChange={(e) => set({ cashbackRate: e.target.value })} />
        </label>
      </div>
    </>
  );
}

function AddCard({ onDone }: { onDone: () => void }) {
  const { error, pending, save } = useSave();
  const [f, setF] = useState<Fields>(blank);
  const [owed, setOwed] = useState("");
  const id = useRef<string | null>(null);
  function submit(e: FormEvent) {
    e.preventDefault();
    id.current ??= crypto.randomUUID();
    const request = id.current;
    save(() => addCard({ ...payload(f), id: request, owed: Number(owed) }), "Card added", () => { setF(blank); setOwed(""); id.current = null; onDone(); });
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
      <CardFields f={f} set={(p) => setF((s) => ({ ...s, ...p }))}>
        <label className="grid gap-1.5 text-xs font-medium">Owed today
          <Input type="number" inputMode="decimal" step="0.01" required placeholder="0.00" value={owed} onChange={(e) => setOwed(e.target.value)} />
        </label>
      </CardFields>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Record purchases from today on. Anything bought earlier is already in &ldquo;Owed today&rdquo;, and it lowers your total balance because it is money you owe.
      </p>
      <FormError>{error}</FormError>
      <Button type="submit" size="sm" className="w-full" disabled={pending}><Plus className="size-4" /> {pending ? "Adding…" : "Add card"}</Button>
    </form>
  );
}

function EditCard({ card, onDone }: { card: CardRow; onDone: () => void }) {
  const { error, pending, save } = useSave();
  const show = (n: number | null) => (n === null ? "" : String(n));
  const [f, setF] = useState<Fields>({ apr: show(card.apr), cashbackRate: show(card.cashbackRate), bank: card.bank ?? "", network: card.network ?? "", holder: card.holder ?? "", name: card.name, last4: card.last4 ?? "", limit: show(card.limit), statementDay: show(card.statementDay), dueDay: show(card.dueDay) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(() => editCard(card.id, payload(f)), "Card updated", onDone); }} className="space-y-4 rounded-xl border border-border p-3">
      <CardFields f={f} set={(p) => setF((s) => ({ ...s, ...p }))} />
      <FormError>{error}</FormError>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save card"}</Button>
    </form>
  );
}
