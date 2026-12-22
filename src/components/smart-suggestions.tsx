"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, ArrowRightLeft, Repeat, TrendingUp } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { useFormat, useSettings } from "./settings-provider";
import { ToolSection } from "./tool-page";
import { createRecurring } from "@/lib/actions";
import { regularPaymentSuggestions, transferSuggestions, watchList, type TransferPair } from "@/lib/smart-suggestions";
import type { PriceRise, Unusual } from "@/lib/watch";
import { convertEntryToTransfer } from "@/lib/convert-transfer-actions";
import { shortDay } from "@/lib/dates";
import type { RegularPayment } from "@/lib/regular-payments";
import type { AccountDTO, CategoryDTO, RecurringDTO } from "@/lib/queries";

/** "Not this one" choices are remembered per tracker on this device. */
function useDismissed(kind: string) {
  const { workspace } = useSettings();
  const key = `dismissed-${kind}:${workspace ?? "default"}`;
  // Suggestions only appear after they load in the browser, so reading storage up front is safe.
  const [dismissed, setDismissed] = useState<string[]>(() => {
    try { return typeof window === "undefined" ? [] : JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { return []; }
  });
  const dismiss = (id: string) => {
    setDismissed((d) => {
      const next = [...d, id].slice(-200);
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  };
  return { dismissed, dismiss };
}

const EVERY = { weekly: "Every week", monthly: "Every month", yearly: "Every year" } as const;

/** Repeating payments found in the activity, offered as subscriptions or bills in one tap. */
export function RegularPaymentSuggestions({ accounts, categories, onAdded }: {
  accounts: AccountDTO[]; categories: CategoryDTO[]; onAdded: (r: RecurringDTO) => void;
}) {
  const router = useRouter();
  const { money } = useFormat();
  const [items, setItems] = useState<RegularPayment[] | null>(null);
  const [pending, start] = useTransition();
  const { dismissed, dismiss } = useDismissed("regular");
  useEffect(() => { void regularPaymentSuggestions().then(setItems).catch(() => setItems([])); }, []);
  const shown = (items ?? []).filter((s) => !dismissed.includes(s.key));
  if (!shown.length) return null;

  function add(s: RegularPayment) {
    start(async () => {
      const input = {
        type: s.type, amount: s.amount, note: s.note, accountId: s.accountId, categoryId: s.categoryId,
        frequency: s.frequency, nextDate: s.nextDate, commitmentType: s.type === "income" ? "other" : s.varies ? "bill" : "subscription",
        autoPost: !s.varies, alertsEnabled: true, remindDaysBefore: 2,
      };
      const res = await createRecurring(input);
      if (!res.ok || !res.data) { toast.error(res.ok ? "Could not add it" : res.error); return; }
      toast.success(`${s.note} added to subscriptions & bills`);
      onAdded({
        id: res.data.id, type: s.type, amount: s.amount, note: s.note, accountId: s.accountId, categoryId: s.categoryId,
        frequency: s.frequency, nextDate: s.nextDate, endDate: null, maxOccurrences: null, occurrenceCount: 0,
        alertsEnabled: true, remindDaysBefore: 2, commitmentType: input.commitmentType, autoPost: !s.varies,
        totalAmount: null, priceHistory: [{ amount: s.amount, at: new Date().toISOString() }], tags: [],
      });
      dismiss(s.key);
      window.dispatchEvent(new Event("forecast-changed"));
      router.refresh();
    });
  }

  return (
    <ToolSection title="Looks like a regular payment" meta={`${shown.length} found in your activity`}>
      {shown.map((s) => {
        const account = accounts.find((a) => a.id === s.accountId)?.name ?? "an account";
        const category = categories.find((c) => c.id === s.categoryId)?.name;
        return (
          <div key={s.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand" aria-hidden><Repeat className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{s.note}</p>
              <p className="text-xs text-muted-foreground">
                {EVERY[s.frequency]} from {account}{category ? `, ${category}` : ""}. Seen {s.seen} times, last on {shortDay(s.lastDate)}.
                {s.varies && " The amount changes, so it will remind you instead of adding it."}
              </p>
            </div>
            <span className="amount shrink-0 text-sm font-semibold">{s.varies ? "about " : ""}{money(s.amount)}</span>
            <div className="flex shrink-0 gap-1.5">
              <Button size="sm" disabled={pending} onClick={() => add(s)}>Add, next {format(parseISO(s.nextDate), "d MMM")}</Button>
              <Button size="sm" variant="ghost" onClick={() => dismiss(s.key)}>Not regular</Button>
            </div>
          </div>
        );
      })}
    </ToolSection>
  );
}

/** Pairs of entries that are really one transfer between the household's own accounts. */
export function TransferSuggestions({ accounts }: { accounts: AccountDTO[] }) {
  const router = useRouter();
  const { money } = useFormat();
  const [pairs, setPairs] = useState<TransferPair[] | null>(null);
  const [pending, start] = useTransition();
  const { dismissed, dismiss } = useDismissed("transfer");
  useEffect(() => { void transferSuggestions().then(setPairs).catch(() => setPairs([])); }, []);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? "another account";
  const shown = (pairs ?? []).filter((p) => !dismissed.includes(`${p.out.id}:${p.into.id}`));
  if (!shown.length) return null;

  function convert(p: TransferPair) {
    start(async () => {
      const res = await convertEntryToTransfer({ id: p.out.id, otherAccountId: p.into.accountId, counterpartId: p.into.id });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success("Converted to a transfer. Balances are unchanged.");
      setPairs((x) => (x ?? []).filter((y) => y !== p));
      window.dispatchEvent(new Event("ledger-changed"));
      router.refresh();
    });
  }

  return (
    <section className="dashboard-panel overflow-hidden" aria-labelledby="transfer-suggestions">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id="transfer-suggestions" className="text-lg font-semibold">Possible transfers between your accounts</h2>
        <p className="text-xs text-muted-foreground">Same amount out of one account and into another within three days</p>
      </div>
      <div className="divide-y divide-border">
        {shown.map((p) => (
          <div key={`${p.out.id}:${p.into.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden><ArrowRightLeft className="size-4" /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">{name(p.out.accountId)} to {name(p.into.accountId)}</p>
              <p className="text-xs text-muted-foreground">
                Spent “{p.out.note || "Untitled"}” on {shortDay(p.out.date)}, received “{p.into.note || "Untitled"}” on {shortDay(p.into.date)}
              </p>
            </div>
            <span className="amount shrink-0 text-sm font-semibold">{money(p.amount)}</span>
            <div className="flex shrink-0 gap-1.5">
              <Button size="sm" disabled={pending} onClick={() => convert(p)}>Make it a transfer</Button>
              <Button size="sm" variant="ghost" onClick={() => dismiss(`${p.out.id}:${p.into.id}`)}>Not a transfer</Button>
            </div>
          </div>
        ))}
      </div>
      <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Converting removes both entries and records one transfer, so spending and income drop but every balance stays the same.</p>
    </section>
  );
}

const REASON = {
  duplicate: "Charged twice for the same amount",
  "first-time": "First purchase here, and larger than you usually spend",
  spike: "Much more than this usually costs",
} as const;

/** Recent charges worth a second look: possible duplicates, big first-time purchases, bills far above normal. */
export function UnusualCharges() {
  const { money } = useFormat();
  const [items, setItems] = useState<Unusual[] | null>(null);
  const { dismissed, dismiss } = useDismissed("unusual");
  useEffect(() => { void watchList().then((w) => setItems(w.unusual)).catch(() => setItems([])); }, []);
  const shown = (items ?? []).filter((u) => !dismissed.includes(u.id));
  if (!shown.length) return null;
  return (
    <section className="dashboard-panel overflow-hidden" aria-labelledby="unusual-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id="unusual-title" className="text-lg font-semibold">Worth a look</h2>
        <p className="text-xs text-muted-foreground">Charges from the last 45 days that stand out</p>
      </div>
      <div className="divide-y divide-border">
        {shown.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-end gap-3 px-4 py-3">
            <span className="hidden size-10 shrink-0 place-items-center rounded-md bg-caution-surface text-caution sm:grid" aria-hidden><AlertTriangle className="size-5" /></span>
            <div className="min-w-0 flex-1 basis-60 text-sm">
              <p className="text-base font-semibold [overflow-wrap:anywhere]">{u.note || "Untitled"} <span className="font-normal text-muted-foreground">on {shortDay(u.date)}</span></p>
              <p className="text-xs text-muted-foreground">
                {REASON[u.kind]}{u.kind === "spike" ? ` (usually about ${money(u.typical)})` : ""}. If it&apos;s wrong, find it in the list below to edit or delete it.
              </p>
            </div>
            <span className="amount mr-auto shrink-0 text-base font-bold sm:mr-0">{money(u.amount)}</span>
            <Button size="sm" variant="outline" onClick={() => dismiss(u.id)}>It&apos;s fine</Button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Regular payments whose price went up, so a renewal never slips past unnoticed. */
export function PriceRises() {
  const { money } = useFormat();
  const [items, setItems] = useState<PriceRise[] | null>(null);
  const { dismissed, dismiss } = useDismissed("price");
  useEffect(() => { void watchList().then((w) => setItems(w.rises)).catch(() => setItems([])); }, []);
  const shown = (items ?? []).filter((r) => !dismissed.includes(`${r.key}:${r.now}`));
  if (!shown.length) return null;
  return (
    <ToolSection title="Prices that went up" meta={`${money(shown.reduce((s, r) => s + (r.now - r.before), 0))} more a time in total`}>
      {shown.map((r) => (
        <div key={r.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-negative/10 text-negative" aria-hidden><TrendingUp className="size-4" /></span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{r.note}</p>
            <p className="text-xs text-muted-foreground">Usually {money(r.before)}, charged {money(r.now)} on {shortDay(r.date)} ({Math.round(((r.now - r.before) / r.before) * 100)}% more)</p>
          </div>
          <Button size="sm" variant="ghost" onClick={() => dismiss(`${r.key}:${r.now}`)}>Got it</Button>
        </div>
      ))}
    </ToolSection>
  );
}
