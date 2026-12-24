"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { CreditCard, FileText, Mail, RefreshCw, RotateCcw, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/date-field";
import { FormError } from "./form-error";
import { useFormat } from "./settings-provider";
import { addEmailEntry, checkGmail, disconnectGmail, ignoreEmailEntry } from "@/lib/gmail/actions";
import type { Connection, Entry } from "@/lib/gmail/inbox";

type Option = { id: string; name: string };
type Account = Option & { type: string };
type Reply = { ok: true; connections: Connection[]; entries: Entry[]; found?: number } | { ok: false; error: string };

const KIND = {
  purchase: { label: "Purchase", icon: ShoppingBag, add: "Add expense", done: "Expense added" },
  refund: { label: "Money in", icon: RotateCcw, add: "Add money in", done: "Money in added" },
  payment: { label: "Card payment", icon: CreditCard, add: "Record payment", done: "Payment recorded as a transfer" },
  statement: { label: "New bill", icon: FileText, add: "Save bill", done: "Bill saved on the card" },
} as const;
const field = "h-10 min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm";
const label = "grid content-start gap-1.5 text-xs font-medium";

export function EmailInbox(props: { configured: boolean; connections: Connection[]; entries: Entry[]; accounts: Account[]; categories: Option[]; notice: string; problem: string }) {
  const router = useRouter();
  const [connections, setConnections] = useState(props.connections);
  const [entries, setEntries] = useState(props.entries);
  const [open, setOpen] = useState("");
  const [confirming, setConfirming] = useState("");
  const [pending, start] = useTransition();

  const apply = (r: Reply, message: string) => {
    if (!r.ok) { toast.error(r.error); return false; }
    setConnections(r.connections); setEntries(r.entries); setOpen(""); toast.success(message); router.refresh();
    return true;
  };
  const run = (work: () => Promise<Reply>, message: (r: Reply & { ok: true }) => string) => start(async () => {
    try { const r = await work(); apply(r, r.ok ? message(r) : ""); }
    catch { toast.error("Couldn't confirm that. Check your connection and try again."); }
  });

  if (!props.configured) return (
    <section className="dashboard-panel page-section space-y-2">
      <h2 className="font-semibold">Gmail isn&apos;t set up yet</h2>
      <p className="text-sm text-muted-foreground">The person who runs this tracker needs to add a Google sign-in key to the server once. After that, a Connect Gmail button appears here.</p>
    </section>
  );

  return (
    <>
      {props.problem && <p role="alert" className="rounded-xl border border-negative/40 bg-negative/5 p-3 text-sm">{props.problem}</p>}
      {props.notice && !props.problem && <p role="status" className="rounded-xl border border-border p-3 text-sm">{props.notice}</p>}

      <section className="dashboard-panel page-section space-y-3">
        {!connections.length ? (
          <>
            <h2 className="flex items-center gap-2 font-semibold"><Mail className="size-4" aria-hidden />Connect your Gmail</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Read-only: the tracker can&apos;t send, delete or change any email.</li>
              <li>Only emails that look like card or bank account alerts are opened. The tracker keeps the amount, shop, date and account, never the email itself.</li>
              <li>Each email waits here until you add it or ignore it.</li>
              <li>You can disconnect at any time, here or in your Google account.</li>
            </ul>
            {/* A plain link: this must be a full page load so the browser follows the redirect to Google. */}
            <a href="/api/gmail/connect" className="inline-flex h-10 w-fit items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground hover:opacity-90">Connect Gmail</a>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold">Connected Gmail</h2>
                <p className="text-xs text-muted-foreground">Checked once a day, or when you press Check now</p>
              </div>
                <Button size="sm" disabled={pending} onClick={() => run(checkGmail, (r) => (r.found ? `${r.found} new ${r.found === 1 ? "email" : "emails"} to review` : "No new bank emails"))}>
                  <RefreshCw className="size-4" aria-hidden />{pending ? "Checking…" : "Check now"}
                </Button>
            </div>
            <ul className="divide-y divide-border/60">
              {connections.map((c) => (
                <li key={c.email} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.email}</p>
                    <p className="text-xs text-muted-foreground">{c.syncedAt ? `Last checked ${format(parseISO(c.syncedAt), "d MMM, h:mm a")}` : "Not checked yet"}</p>
                    {c.lastError && <p role="alert" className="text-sm text-negative">{c.lastError} <a href="/api/gmail/connect" className="text-link">Connect again</a></p>}
                  </div>
                  <div className="flex gap-1">
                    {confirming === c.email
                      ? <><Button size="sm" variant="destructive" disabled={pending} onClick={() => { setConfirming(""); run(() => disconnectGmail(c.email), () => "Gmail disconnected"); }}>Confirm disconnect</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirming("")}>Keep</Button></>
                      : <Button size="sm" variant="ghost" disabled={pending} aria-label={`Disconnect ${c.email}`} onClick={() => setConfirming(c.email)}>Disconnect</Button>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-1">
              {/* A plain link, as above: Google asks which account to use. */}
              <a href="/api/gmail/connect" className="inline-flex h-9 w-fit items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted">Connect another Gmail</a>
              <p className="text-xs text-muted-foreground">Its owner has to sign in to Google and agree. Their bank emails will wait here, in your list.</p>
            </div>
          </>
        )}
      </section>

      {connections.length > 0 && (
        <section className="dashboard-panel page-section">
          <h2 className="font-semibold">Waiting for you{entries.length ? ` · ${entries.length}` : ""}</h2>
          {!entries.length ? (
            <div className="mt-2 space-y-2 text-sm text-muted-foreground">
              <p>No bank emails are waiting.</p>
              <p>If your bank doesn&apos;t email you about purchases yet, turn on email alerts in your bank&apos;s app or website (often under Alerts or Notifications), sent to {connections.length === 1 ? connections[0].email : "a Gmail connected above"}.</p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-border/60">
              {entries.map((e) => (
                <Row key={e.id} entry={e} accounts={props.accounts} categories={props.categories} showMailbox={connections.length > 1} open={open === e.id} busy={pending}
                  toggle={() => setOpen(open === e.id ? "" : e.id)} apply={apply}
                  ignore={() => run(() => ignoreEmailEntry(e.id), () => "Email ignored")} />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

function Row({ entry: e, accounts, categories, showMailbox, open, busy, toggle, apply, ignore }: {
  entry: Entry; accounts: Account[]; categories: Option[]; showMailbox: boolean; open: boolean; busy: boolean;
  toggle: () => void; apply: (r: Reply, message: string) => boolean; ignore: () => void;
}) {
  const { money } = useFormat();
  const kind = KIND[e.kind];
  const Icon = kind.icon;
  const card = accounts.find((a) => a.id === e.accountId);
  const label = e.kind === "refund" && card?.type === "card" ? "Refund" : kind.label;
  const title = e.kind === "purchase" || e.kind === "refund" ? e.merchant || e.subject : `${kind.label} ${e.merchant}`.trim();
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {title.startsWith(kind.label) ? "" : `${label} · `}{format(parseISO(e.date), "d MMM yyyy")} · {card?.name ?? (e.last4 ? `Ending in ${e.last4}` : "Account not recognised")}
          </p>
          {showMailbox && e.mailbox && <p className="truncate text-xs text-muted-foreground">From {e.mailbox}</p>}
          {e.recorded && <p className="text-xs font-medium text-negative">Looks like this is already in your tracker.</p>}
        </div>
        <div className="flex w-full items-center justify-end gap-1 pl-12 sm:w-auto sm:pl-0">
          <span className="mr-auto text-sm font-semibold tabular-nums sm:mr-2">{e.amount === null ? "No amount" : money(e.amount)}</span>
          <Button size="sm" variant={open ? "ghost" : "outline"} disabled={busy} onClick={toggle}>{open ? "Close" : "Review"}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={ignore}>Ignore</Button>
        </div>
      </div>
      {open && <Review entry={e} accounts={accounts} categories={categories} apply={apply} />}
    </li>
  );
}

function Review({ entry: e, accounts, categories, apply }: { entry: Entry; accounts: Account[]; categories: Option[]; apply: (r: Reply, message: string) => boolean }) {
  const kind = KIND[e.kind];
  const cardOnly = e.kind === "payment" || e.kind === "statement";
  const cards = accounts.filter((a) => a.type === "card");
  const others = accounts.filter((a) => a.type !== "card");
  const [amount, setAmount] = useState(e.amount === null ? "" : e.amount.toFixed(2));
  const [date, setDate] = useState(e.date);
  // A purchase can come from a card or a bank account, so an unknown one is never guessed.
  const [account, setAccount] = useState(e.accountId ?? (cardOnly && cards.length === 1 ? cards[0].id : ""));
  const [note, setNote] = useState(e.merchant);
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState(others.length === 1 ? others[0].id : "");
  const [due, setDue] = useState(e.due ?? "");
  const [minimum, setMinimum] = useState(e.minimum === null ? "" : e.minimum.toFixed(2));
  const [error, setError] = useState("");
  const onCard = cards.some((c) => c.id === account);
  const [pending, start] = useTransition();

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setError("");
    start(async () => {
      try {
        const r = await addEmailEntry({
          id: e.id, account, amount: Number(amount), date, note: note.trim() || (onCard ? "" : e.kind === "refund" ? "Money in" : "Bank payment"), category: category || null, from: from || null,
          due: due || null, minimum: minimum.trim() ? Number(minimum) : null,
        });
        if (!r.ok) setError(r.error); else apply(r, kind.done);
      } catch { setError("Couldn't confirm the save. Try again: it won't be recorded twice."); }
    });
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
      <p className="text-xs text-muted-foreground sm:col-span-3">From “{e.subject}” · {e.sender}. Check each field against the email before saving.</p>
      {e.amount === null && <p className="text-sm font-medium sm:col-span-3">The email didn&apos;t give an amount in your tracker&apos;s currency. Enter the amount from your bank.</p>}
      <label className={label}>{e.kind === "statement" ? "Bill total" : "Amount"}
        <Input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(x) => setAmount(x.target.value)} />
      </label>
      <div className={label}>{e.kind === "statement" ? "Statement date" : "Date"}<DateField value={date} onChange={setDate} aria-label="Date" /></div>
      <label className={label}>{cardOnly ? "Card" : e.kind === "refund" ? "Paid into" : "Paid with"}
        <select required value={account} onChange={(x) => setAccount(x.target.value)} className={field}>
          <option value="">Choose</option>
          {(cardOnly ? cards : accounts).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      {(e.kind === "purchase" || e.kind === "refund") && (
        <label className={`${label} sm:col-span-2`}>Note
          <Input maxLength={200} value={note} onChange={(x) => setNote(x.target.value)} placeholder="Shop or what it was for" />
        </label>
      )}
      {e.kind === "purchase" && (
        <label className={label}>Category
          <select value={category} onChange={(x) => setCategory(x.target.value)} className={field}>
            <option value="">No category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {e.kind === "payment" && (
        <label className={`${label} sm:col-span-2`}>Paid from
          <select required value={from} onChange={(x) => setFrom(x.target.value)} className={field}>
            <option value="">Choose account</option>
            {others.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}
      {e.kind === "statement" && (
        <>
          <div className={label}>Pay by (optional)<DateField value={due} onChange={setDue} aria-label="Payment due date" /></div>
          <label className={label}>Minimum payment (optional)
            <Input type="number" inputMode="decimal" min="0" step="0.01" value={minimum} onChange={(x) => setMinimum(x.target.value)} />
          </label>
        </>
      )}
      <p className="text-xs text-muted-foreground sm:col-span-3">
        {e.kind === "payment" ? "Recorded as a transfer to the card, not as spending."
          : e.kind === "statement" ? "Saves the bill on the card so you can see what is due. No entry is added."
          : e.kind === "refund" ? "Added as income on this account, or as money back if it is a card." : "Added as an expense, the same as entering it by hand."}
      </p>
      <div className="sm:col-span-3"><FormError>{error}</FormError></div>
      <Button type="submit" size="sm" className="justify-self-start" disabled={pending || !account || !(Number(amount) > 0)}>{pending ? "Saving…" : kind.add}</Button>
    </form>
  );
}
