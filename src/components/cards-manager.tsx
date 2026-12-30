"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ChevronDown, ChevronRight, FileText, History, Pencil, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DateField } from "@/components/date-field";
import { CardDue, CardExtras, CardLimit, owedWord } from "./card-details";
import { CardFace, CardThumb } from "./card-face";
import { MoreActions } from "./more-actions";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { DropdownMenuItem, DropdownMenuSeparator } from "./ui/dropdown-menu";
import { FormError } from "./form-error";
import { ManagerPage } from "./manager-panel";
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
  const [adding, setAdding] = useState(false);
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
  // What needs paying first is first; the rest keep their own order.
  const dueKey = ({ s }: { s: ReturnType<typeof cardStatus> }) => ((s.remaining ?? 0) > 0 && s.due) || "9999";
  const status = cards.map((c) => ({ c, s: cardStatus(c, today) })).sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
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
              {canEdit && <Button className="mt-4 !h-11 sm:!h-9" onClick={() => setAdding(true)}><Plus className="size-4" /> Add a card</Button>}
            </ToolEmpty>
          ) : (
            <section className="min-w-0">
              <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <h2 className="text-sm font-semibold">Your cards</h2>
                {canEdit && <Button size="sm" variant="outline" className="!h-11 sm:!h-9" onClick={() => setAdding(true)}><Plus className="size-3.5" /> Add a card</Button>}
              </div>
              <div className="divide-y divide-border overflow-hidden rounded-[20px] border border-[var(--panel-edge)] bg-card">
                {status.map(({ c }) => <Card key={c.id} card={c} today={today} canEdit={canEdit} from={fromAccounts} accounts={accounts} categories={categories} onChange={changed} />)}
              </div>
            </section>
          )}
          after={<>
            {canEdit && cards.length > 0 && (
              <ToolSection title="Less typing">
                <Shortcut href="/?tab=settings" title="Bill reminders">After each statement day, before the due date, and if a payment is late</Shortcut>
                <Shortcut href="/email-inbox" title="Read card emails from Gmail">Purchases, payments and new bills, added when you approve them</Shortcut>
                {imports && <Shortcut href="/imports" title="Import a card statement">Fill in purchases you missed</Shortcut>}
              </ToolSection>
            )}
            {archived.length > 0 && (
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
          </>}
        />
      </div>
      <FormDialog open={adding} onOpenChange={setAdding} title="Add a card" description="Only the name and what you owe today are needed. You can fill in the rest later.">
        <AddCard onDone={() => { setAdding(false); changed(); }} />
      </FormDialog>
    </ManagerPage>
  );
}

/** A link to a tool that saves entering things by hand. */
function Shortcut({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{children}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function FormDialog({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="form-dialog sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

type Panel = "pay" | "statement" | "edit" | "purchase";

function Card({ card: c, today, canEdit, from, accounts, categories, onChange }: {
  card: CardRow; today: string; canEdit: boolean; from: AccountDTO[]; accounts: AccountDTO[]; categories: CategoryDTO[]; onChange: () => void;
}) {
  const { money } = useFormat();
  // "Pay" on Overview opens this card with its payment form ready.
  const params = useSearchParams();
  const asked = params.get("card") === c.id;
  const [panel, setPanel] = useState<Panel | null>(asked && canEdit ? (params.get("pay") ? "pay" : params.get("bill") ? "statement" : null) : null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (asked) ref.current?.scrollIntoView({ block: "center" }); }, [asked]);
  const { manage } = useManage(onChange);
  const s = cardStatus(c, today);
  const show = (p: Panel) => ({ open: panel === p, onOpenChange: (open: boolean) => setPanel(open ? p : null) });
  const done = () => { setPanel(null); onChange(); };
  const activity = `/accounts/${c.id}`;
  const next = !canEdit || s.remaining !== null ? null : s.close ? { panel: "statement" as const, label: "Enter bill" } : { panel: "edit" as const, label: "Add bill dates" };
  return (
    <article ref={ref} className="px-4 py-4 sm:px-5" aria-label={c.name}>
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto_auto] sm:gap-x-5 lg:grid-cols-[7rem_minmax(0,1.3fr)_minmax(9rem,1fr)_9rem_auto]">
        {/* Selecting a card opens its purchases and payments, the same page other accounts open. */}
        <Link href={activity} tabIndex={-1} aria-hidden className="block rounded-[10px] transition-opacity hover:opacity-90"><CardThumb card={c} /></Link>
        <div className="min-w-0">
          <h3 className="break-words text-sm font-semibold sm:text-base"><Link href={activity} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand">{c.name}</Link></h3>
          <CardDue card={c} status={s} />
          {next && <button type="button" onClick={() => setPanel(next.panel)} className="text-link -my-2 min-h-11 text-xs sm:my-0 sm:min-h-0">{next.label}</button>}
        </div>
        <div className="col-span-3 max-lg:empty:hidden sm:col-span-4 sm:row-start-2 lg:col-span-1 lg:row-start-auto"><CardLimit card={c} status={s} /></div>
        <div className="text-right max-sm:col-start-3 max-sm:row-start-1">
          <p className="amount text-base font-semibold sm:text-lg">{money(Math.abs(c.owed))}</p>
          <p className="text-xs text-muted-foreground">{owedWord(c.owed)}</p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-1 max-sm:col-span-3 max-sm:justify-between">
            <Button size="sm" variant={(s.remaining ?? 0) > 0 ? "default" : "outline"} className="!h-11 max-sm:flex-1 sm:!h-9" aria-label={`Pay ${c.name}`} onClick={() => setPanel("pay")}>Pay card</Button>
            <MoreActions label={`More actions for ${c.name}`}>
              <DropdownMenuItem onClick={() => setPanel("purchase")}><ShoppingBag /> Add a purchase</DropdownMenuItem>
              {s.close && <DropdownMenuItem onClick={() => setPanel("statement")}><FileText /> Enter bill</DropdownMenuItem>}
              <DropdownMenuItem render={<Link href={activity} />}><History /> See activity</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setPanel("edit")}><Pencil /> Edit card</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => manage(setAccountArchived(c.id, true), "Card archived")}><Archive /> Archive card</DropdownMenuItem>
              <ConfirmDialog
                trigger={<DropdownMenuItem variant="destructive" closeOnClick={false} nativeButton render={<button type="button" className="w-full" />}><Trash2 /> Delete card</DropdownMenuItem>}
                title={`Delete "${c.name}"?`}
                description="Every purchase and payment on this card will be deleted too. This can't be undone. Archive it instead to keep the history."
                onConfirm={() => manage(deleteAccount(c.id), "Card deleted")}
              />
            </MoreActions>
          </div>
        )}
      </div>
      {s.difference !== null && s.difference !== 0 && (
        <p className="mt-3 rounded-lg bg-muted/60 p-2.5 text-xs">
          Your {day(s.close!)} bill is {money(Math.abs(s.difference))} {s.difference > 0 ? "more" : "less"} than what is recorded here.{" "}
          {s.difference > 0 ? "Some purchases, interest or fees may be missing." : "A purchase may be recorded twice, or a payment or refund is missing."}
        </p>
      )}
      {!canEdit && <div className="mt-3 empty:hidden"><CardExtras card={c} status={s} /></div>}
      <FormDialog {...show("pay")} title={`Pay ${c.name}`} description="Records a payment you made. It doesn't move real money, and it isn't counted as spending.">
        <CardExtras card={c} status={s} />
        <Pay card={c} due={s.remaining} from={from} today={today} onDone={done} />
      </FormDialog>
      {s.close && (
        <FormDialog {...show("statement")} title={`${c.name} bill`} description="You're reminded before the due date. The total is compared with what is recorded here; no entry or balance changes.">
          {s.difference === 0 && <p className="text-xs text-positive">Matches what is recorded here.</p>}
          <Statement card={c} close={s.close} due={s.due} onDone={done} />
        </FormDialog>
      )}
      <FormDialog {...show("edit")} title={`Edit ${c.name}`} description="Changing these details never changes what you owe.">
        <EditCard card={c} onDone={done} />
      </FormDialog>
      {panel === "purchase" && <TransactionDialog accounts={accounts} categories={categories} defaultAccountId={c.id} {...show("purchase")} />}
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
    <form onSubmit={submit} className="grid gap-4">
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
      <p className="text-xs text-muted-foreground empty:hidden">
        {Number(amount) > Math.max(0, card.owed) && ` It is more than the ${money(Math.max(0, card.owed))} recorded as owed.`}
        {source && Number(amount) > source.balance && ` It is more than the ${balanceMoney(source.balance)} in ${source.name}.`}
      </p>
      <FormError>{error}</FormError>
      <Button type="submit" className="!h-11 w-full" disabled={pending || !account || !(Number(amount) > 0)}>{pending ? "Saving…" : "Record payment"}</Button>
    </form>
  );
}

function Statement({ card, close, due: usual, onDone }: { card: CardRow; close: string; due: string | null; onDone: () => void }) {
  const { error, pending, save } = useSave();
  const [amount, setAmount] = useState(card.statementDate === close && card.statementAmount !== null ? String(card.statementAmount) : "");
  const [due, setDue] = useState(usual ?? "");
  const [minimum, setMinimum] = useState(card.statementDate === close && card.statementMinimum !== null ? String(card.statementMinimum) : "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(() => enterStatement({ id: card.id, date: close, amount: Number(amount), due: due || null, minimum: optional(minimum) }), "Bill saved", onDone); }} className="space-y-4">
      <div className="grid gap-4">
        <label className="grid content-start gap-1.5 text-xs font-medium">Total on the {day(close)} bill
          <Input type="number" inputMode="decimal" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="grid content-start gap-1.5 text-xs font-medium">Due date on the bill<DateField value={due} onChange={setDue} aria-label="Due date on the bill" /></div>
        <label className="grid content-start gap-1.5 text-xs font-medium">Minimum payment
          <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Optional" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
        </label>
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" className="!h-11 w-full" disabled={pending || amount.trim() === ""}>{pending ? "Saving…" : "Save bill"}</Button>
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
      <div className="mx-auto w-full max-w-60"><CardFace small card={{ ...f, last4: f.last4 || null }} /></div>
      <label className="grid gap-1.5 text-xs font-medium">Card name
        <Input value={f.name} maxLength={60} required placeholder={cardExample(country)} onChange={(e) => set({ name: e.target.value })} />
      </label>
      {children}
      <div className="grid grid-cols-2 gap-3">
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
      </div>
      {/* A wrong value in here must open the section, or the browser can't show which field it is. */}
      <details className="group/more rounded-xl border border-border" onInvalidCapture={(e) => { e.currentTarget.open = true; }}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          More details <span className="text-xs font-normal text-muted-foreground">bank, interest, cashback</span>
          <ChevronDown className="ml-auto size-4 transition-transform group-open/more:rotate-180" aria-hidden />
        </summary>
        <div className="grid grid-cols-2 gap-3 border-t border-border p-3">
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
        <label className="grid content-start gap-1.5 text-xs font-medium">Interest rate, % a year
          <Input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="Optional" value={f.apr} onChange={(e) => set({ apr: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5 text-xs font-medium">Cashback, %
          <Input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="Optional" value={f.cashbackRate} onChange={(e) => set({ cashbackRate: e.target.value })} />
        </label>
        </div>
      </details>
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
    <form onSubmit={submit} className="space-y-4">
      <CardFields f={f} set={(p) => setF((s) => ({ ...s, ...p }))}>
        <label className="grid gap-1.5 text-xs font-medium">Owed today
          <Input type="number" inputMode="decimal" step="0.01" required placeholder="0.00" value={owed} onChange={(e) => setOwed(e.target.value)} />
        </label>
      </CardFields>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Record purchases from today on. Anything bought earlier is already in &ldquo;Owed today&rdquo;, and it lowers your total balance because it is money you owe.
      </p>
      <FormError>{error}</FormError>
      <Button type="submit" className="!h-11 w-full" disabled={pending}>{pending ? "Adding…" : "Add card"}</Button>
    </form>
  );
}

function EditCard({ card, onDone }: { card: CardRow; onDone: () => void }) {
  const { error, pending, save } = useSave();
  const show = (n: number | null) => (n === null ? "" : String(n));
  const [f, setF] = useState<Fields>({ apr: show(card.apr), cashbackRate: show(card.cashbackRate), bank: card.bank ?? "", network: card.network ?? "", holder: card.holder ?? "", name: card.name, last4: card.last4 ?? "", limit: show(card.limit), statementDay: show(card.statementDay), dueDay: show(card.dueDay) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(() => editCard(card.id, payload(f)), "Card updated", onDone); }} className="space-y-4">
      <CardFields f={f} set={(p) => setF((s) => ({ ...s, ...p }))} />
      <FormError>{error}</FormError>
      <Button type="submit" className="!h-11 w-full" disabled={pending}>{pending ? "Saving…" : "Save card"}</Button>
    </form>
  );
}
