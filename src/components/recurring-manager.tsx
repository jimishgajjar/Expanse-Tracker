"use client";

import { DateField } from "@/components/date-field";
import { useId, useState, useTransition, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Bell, History, Pencil, Plus, Trash2, X, Repeat } from "lucide-react";
import { ManagerPanel, PanelCreate, useInPage } from "./manager-panel";
import { PriceRises, RegularPaymentSuggestions } from "./smart-suggestions";
import { ToolEmpty, ToolPage, ToolSection, ToolSummary } from "./tool-page";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { TagInput } from "./tag-input";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useFormat } from "@/components/settings-provider";
import {
  createRecurring,
  deleteRecurring,
  updateRecurring,
} from "@/lib/actions";
import { commitmentTotals, isActive, perMonth } from "@/lib/commitments";
import { emiPayment, emiPlan } from "@/lib/emi";
import { EmiFieldset, EmiProgress, type EmiFields } from "./emi-plan";
import { todayISO } from "@/lib/dates";
import { REPEATS, repeatLabel } from "@/lib/recurring-date";
import { cn } from "@/lib/utils";
import type { AccountDTO, CategoryDTO, RecurringDTO, TagRef } from "@/lib/queries";

const NONE = "__none__";
const FREQS = Object.entries(REPEATS).map(([value, label]) => ({ value, label }));
const KINDS = [
  { value: "subscription", label: "Subscription" },
  { value: "bill", label: "Bill" },
  { value: "emi", label: "EMI or instalment" },
  { value: "other", label: "Other" },
];

// Cadence normalisation and the "still charging" test live in lib/commitments
// so this sheet and the Insights tab can never quote different totals.

export function RecurringManager({
  trigger,
  recurring,
  accounts,
  categories,
}: {
  trigger: ReactElement;
  recurring: RecurringDTO[];
  accounts: AccountDTO[];
  categories: CategoryDTO[];
}) {
  const { money } = useFormat();
  const [items, setItems] = useState(recurring);
  const onAdded = (r: RecurringDTO) => setItems((x) => [...x, r]);
  const onRemoved = (id: string) =>
    setItems((x) => x.filter((r) => r.id !== id));
  const onUpdated = (r: RecurringDTO) =>
    setItems((x) => x.map((it) => (it.id === r.id ? r : it)));
  // Ended rules (past their end date or out of repeats) still list below for
  // reference, but they no longer cost anything so they stay out of the total.
  const { expenses, monthly, monthlyIncome } = commitmentTotals(items, todayISO());
  const page = useInPage();

  const known = ["subscription", "bill", "emi"];
  const groups = [
    {
      key: "subscription",
      label: "Subscriptions",
      rules: items.filter(
        (r) => r.type === "expense" && r.commitmentType === "subscription",
      ),
    },
    {
      key: "bill",
      label: "Bills",
      rules: items.filter(
        (r) => r.type === "expense" && r.commitmentType === "bill",
      ),
    },
    {
      key: "emi",
      label: "EMIs & instalments",
      rules: items.filter(
        (r) => r.type === "expense" && r.commitmentType === "emi",
      ),
    },
    {
      key: "other",
      label: "Other recurring",
      rules: items.filter(
        (r) => r.type === "expense" && !known.includes(r.commitmentType),
      ),
    },
    {
      key: "income",
      label: "Income",
      rules: items.filter((r) => r.type === "income"),
    },
  ].filter((g) => g.rules.length > 0);

  const next = [...expenses].sort((x, y) => x.nextDate.localeCompare(y.nextDate))[0];

  return (
    <ManagerPanel
      trigger={trigger}
      title="Subscriptions & bills"
      icon={Repeat}
      description="Manage scheduled payments, instalments, and recurring income."
    >
      <ToolPage
        summary={
          <ToolSummary
            items={[
              { label: "Committed each month", value: money(monthly), hint: `${expenses.length} active ${expenses.length === 1 ? "payment" : "payments"}` },
              { label: "Over a year", value: money(monthly * 12), hint: "At today's prices" },
              next
                ? { label: "Next payment", value: money(next.amount), hint: `${next.note || "Recurring"}, ${format(parseISO(next.nextDate), "EEE d MMM")}` }
                : { label: "Next payment", value: "None", hint: "Nothing scheduled" },
              ...(monthlyIncome > 0 ? [{ label: "Recurring income", value: money(monthlyIncome), hint: "Each month", tone: "positive" as const }] : []),
            ]}
          />
        }
        main={<>
          {page && <PriceRises />}
          {page && <RegularPaymentSuggestions accounts={accounts} categories={categories} onAdded={onAdded} />}
          {items.length === 0 ? (
            <ToolEmpty title="Nothing recurring yet">
              Add rent, phone plans, streaming and loan instalments once. They show up on your forecast and remind you before they are due.
            </ToolEmpty>
          ) : (
            groups.map((g) => (
              <ToolSection
                key={g.key}
                title={`${g.label} (${g.rules.length})`}
                meta={g.key === "income" ? undefined : `${money(g.rules.reduce((sum, r) => sum + (g.key !== "emi" || isActive(r, todayISO()) ? perMonth(r.amount, r.frequency) : 0), 0))} a month${g.key === "emi" && g.rules.some((r) => emiPlan(r)?.left) ? `, ${money(g.rules.reduce((sum, r) => sum + (emiPlan(r)?.leftAmount ?? 0), 0))} left to pay` : ""}`}
              >
                {g.rules.map((r) => (
                  <RuleRow key={r.id} rule={r} accounts={accounts} categories={categories} onRemoved={onRemoved} onUpdated={onUpdated} />
                ))}
              </ToolSection>
            ))
          )}
        </>}
        aside={
          <PanelCreate title="Add a subscription or bill" defaultOpen={items.length === 0}>
            <RecurringForm accounts={accounts} categories={categories} onSaved={onAdded} />
          </PanelCreate>
        }
      />
    </ManagerPanel>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** Create OR edit a recurring rule. With `editing`, it pre-fills and calls
    updateRecurring (which logs a price change + makes the next charge use the
    new amount); otherwise it creates. */
function RecurringForm({
  accounts,
  categories,
  editing,
  onSaved,
  onCancel,
}: {
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  editing?: RecurringDTO;
  onSaved: (r: RecurringDTO) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [type, setType] = useState<"income" | "expense">(
    editing?.type ?? "expense",
  );
  const [kind, setKind] = useState(
    editing && editing.type === "expense"
      ? editing.commitmentType
      : "subscription",
  );
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [accountId, setAccountId] = useState(
    editing?.accountId ?? accounts[0]?.id ?? "",
  );
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? NONE);
  const tagInputId = useId();
  const [selectedTags, setSelectedTags] = useState<TagRef[]>(editing?.tags ?? []);
  const [tagsPending, setTagsPending] = useState(false);
  const [frequency, setFrequency] = useState(editing?.frequency ?? "monthly");
  const [note, setNote] = useState(editing?.note ?? "");
  const [nextDate, setNextDate] = useState(editing?.nextDate ?? todayISO());
  const [endDate, setEndDate] = useState(editing?.endDate ?? "");
  const [maxOccurrences, setMaxOccurrences] = useState(
    editing?.maxOccurrences != null ? String(editing.maxOccurrences) : "",
  );
  const text = (n: number | null | undefined) => (n == null ? "" : String(n));
  const [emi, setEmi] = useState({ principal: text(editing?.principal), rate: text(editing?.interestRate), paid: editing ? String(editing.occurrenceCount) : "" });
  // An amount typed by hand always wins over the one worked out.
  const [amountTyped, setAmountTyped] = useState(!!editing);
  const [autoPost, setAutoPost] = useState(editing?.autoPost ?? true);
  const [alertsEnabled, setAlertsEnabled] = useState(
    editing?.alertsEnabled ?? true,
  );
  const [remindDaysBefore, setRemindDaysBefore] = useState(
    editing ? String(editing.remindDaysBefore) : "2",
  );
  const cats = categories.filter((c) => c.kind === type);
  const isEmi = type === "expense" && kind === "emi";
  const nextLabel = type === "income" ? "Next date" : isEmi ? "Next payment" : "Next charge";
  const number = (v: string) => (v.trim() ? Number(v) : null);
  const calculated = isEmi && emi.principal && emi.rate.trim() && maxOccurrences ? emiPayment(Number(emi.principal), Number(emi.rate), Number(maxOccurrences), frequency) : null;
  const shownAmount = isEmi && !amountTyped ? (calculated?.toFixed(2) ?? "") : amount;
  const amt = Number(shownAmount);
  const samePlan = !!editing && amt === editing.amount && number(maxOccurrences) === editing.maxOccurrences;
  // Only instalments use these; anything else keeps the count it has.
  const planPart = {
    principal: isEmi ? number(emi.principal) : null,
    interestRate: isEmi ? number(emi.rate) : null,
    // A total entered before plans existed stays until the payments change.
    totalAmount: isEmi && samePlan ? editing.totalAmount : null,
  };
  const paid = isEmi ? (number(emi.paid) ?? 0) : (editing?.occurrenceCount ?? 0);
  const dueDay = editing?.nextDate === nextDate ? editing.dueDay : null;
  const plan = isEmi && amt > 0 ? emiPlan({ amount: amt, frequency, nextDate, dueDay, maxOccurrences: number(maxOccurrences), occurrenceCount: paid, ...planPart }) : null;
  const setPlan = ({ count, ...rest }: Partial<EmiFields>) => {
    if (count !== undefined) setMaxOccurrences(count);
    setEmi((e) => ({ ...e, ...rest }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (tagsPending) return;
    const payload = {
      type,
      amount: amt,
      tagIds: selectedTags.map((tag) => tag.id),
      note,
      accountId,
      categoryId: categoryId === NONE ? null : categoryId,
      frequency,
      nextDate,
      endDate: endDate || null,
      maxOccurrences: maxOccurrences ? Number(maxOccurrences) : null,
      alertsEnabled,
      remindDaysBefore: Number(remindDaysBefore) || 0,
      commitmentType: type === "income" ? "other" : kind,
      autoPost,
      ...planPart,
      ...(isEmi ? { occurrenceCount: paid } : {}),
    };
    start(async () => {
      const res = editing
        ? await updateRecurring(editing.id, payload)
        : await createRecurring(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Updated" : "Added");

      // Mirror the server's price-history logic for the optimistic row.
      const now = new Date().toISOString();
      let priceHistory: { amount: number; at: string }[];
      if (editing) {
        priceHistory = editing.priceHistory ?? [];
        if (amt !== editing.amount) {
          if (priceHistory.length === 0)
            priceHistory = [{ amount: editing.amount, at: now }];
          priceHistory = [...priceHistory, { amount: amt, at: now }];
        }
      } else {
        priceHistory = [{ amount: amt, at: now }];
      }

      onSaved({
        id: editing?.id ?? res.data!.id,
        tags: selectedTags,
        type,
        amount: amt,
        note,
        accountId,
        categoryId: categoryId === NONE ? null : categoryId,
        frequency,
        nextDate,
        dueDay,
        endDate: endDate || null,
        maxOccurrences: maxOccurrences ? Number(maxOccurrences) : null,
        occurrenceCount: paid,
        alertsEnabled,
        remindDaysBefore: Number(remindDaysBefore) || 0,
        commitmentType: type === "income" ? "other" : kind,
        autoPost,
        ...planPart,
        priceHistory,
      });

      if (!editing) {
        setSelectedTags([]);
        setAmount("");
        setNote("");
        setEndDate("");
        setMaxOccurrences("");
        setEmi({ principal: "", rate: "", paid: "" });
        setAmountTyped(false);
      }
      window.dispatchEvent(new Event("forecast-changed"));
      router.refresh();
    });
  }

  // Editing a rule that already uses advanced settings shows them; a new rule starts short.
  const advancedOpen = !!editing && (!!endDate || (!!maxOccurrences && !isEmi) || selectedTags.length > 0 || !autoPost);

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
        {(["expense", "income"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => {
              setType(t);
              setCategoryId(NONE);
            }}
            className={cn(
              "min-h-11 rounded-md py-2 text-sm font-medium capitalize transition-colors",
              type === t
                ? t === "income"
                  ? "bg-positive/15 text-positive"
                  : "bg-negative/15 text-negative"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {type === "expense" && (
        <Field label="Type">
          <Select
            value={kind}
            onValueChange={(v) => setKind(v as string)}
            items={KINDS}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((k) => (
                <SelectItem key={k.value} value={k.value}>
                  {k.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <Field label="Name">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="For example Netflix, mobile plan, phone instalment"
        />
      </Field>


      <div className={cn("grid grid-cols-1 gap-3", !isEmi && "min-[400px]:grid-cols-2")}>
        {!isEmi && <Field label={autoPost ? "Amount" : "Estimated amount"}>
          <Input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setAmountTyped(true); }}
            placeholder={autoPost ? "Amount" : "Est. amount"}
            required
          />
        </Field>}
        <Field label="Frequency">
          <Select
            value={frequency}
            onValueChange={(v) => setFrequency(v as string)}
            items={FREQS}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FREQS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field label={nextLabel}>
        <DateField value={nextDate} onChange={setNextDate} aria-label={nextLabel} />
      </Field>

      {isEmi && (
        <EmiFieldset
          fields={{ ...emi, count: maxOccurrences }}
          set={setPlan}
          unit={frequency === "weekly" ? "week" : frequency === "biweekly" ? "2-week period" : frequency === "yearly" ? "year" : "month"}
          calculated={calculated}
          amount={shownAmount}
          onAmount={(v) => { setAmount(v); setAmountTyped(v !== ""); }}
          plan={plan}
          find={{ accountId, amount: amt, note, before: nextDate }}
        />
      )}

      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <Field label="Account">
          <Select
            value={accountId}
            onValueChange={(v) => setAccountId(v as string)}
            items={accounts.map((a) => ({ value: a.id, label: a.name }))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Category">
          <Select
            value={categoryId}
            onValueChange={(v) => setCategoryId(v as string)}
            items={[
              { value: NONE, label: "No category" },
              ...cats.map((c) => ({ value: c.id, label: c.name })),
            ]}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No category</SelectItem>
              {cats.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <details open={advancedOpen || undefined} className="group/more rounded-lg border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          More options
          <span className="text-xs font-normal text-muted-foreground group-open/more:hidden">End date, tags, reminders</span>
        </summary>
        <div className="space-y-4 border-t p-3">
      <Field label="Ends (optional)">
        <DateField value={endDate} min={nextDate} onChange={setEndDate} clearable placeholder="No end date" aria-label="Ends" />
      </Field>
      {!isEmi && (
        <Field label="Stop after this many (optional)">
          <Input
            type="number"
            inputMode="numeric"
            min="1"
            value={maxOccurrences}
            onChange={(e) => setMaxOccurrences(e.target.value)}
            placeholder="No limit"
          />
        </Field>
      )}

      <div className="space-y-1.5">
        <label htmlFor={tagInputId} className="text-xs font-medium text-muted-foreground">Tags (optional)</label>
        <TagInput id={tagInputId} value={selectedTags} onChange={setSelectedTags} onPendingChange={setTagsPending} />
        <p className="text-xs text-muted-foreground">Tags also appear on future automatic payments.</p>
      </div>

        <label className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            checked={!autoPost}
            onChange={(e) => setAutoPost(!e.target.checked)}
            className="size-4 accent-primary"
          />
          {type === "income" ? "I add this income myself. Don't add it automatically" : "The amount changes each time. Remind me to log it instead of adding it"}
        </label>

      <div className="rounded-lg border p-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={alertsEnabled}
            onChange={(e) => setAlertsEnabled(e.target.checked)}
            className="size-4 accent-primary"
          />
          <Bell className="size-3.5 text-muted-foreground" /> Remind me by email and on my devices
        </label>
        {alertsEnabled && (
          <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            Remind me
            <Input
              type="number"
              inputMode="numeric"
              min="0"
              max="30"
              value={remindDaysBefore}
              onChange={(e) => setRemindDaysBefore(e.target.value)}
              className="h-7 w-16"
            />
            day(s) before.
          </label>
        )}
      </div>

        </div>
      </details>

      <div className="flex gap-2">
        {editing && onCancel && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" className="flex-1" disabled={pending || tagsPending}>
          {editing ? (
            "Save changes"
          ) : (
            <>
              <Plus className="size-4" /> Add
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

function RuleRow({
  rule,
  accounts,
  categories,
  onRemoved,
  onUpdated,
}: {
  rule: RecurringDTO;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  onRemoved: (id: string) => void;
  onUpdated: (r: RecurringDTO) => void;
}) {
  const router = useRouter();
  const { money } = useFormat();
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const cat = categories.find((c) => c.id === rule.categoryId);
  const color = cat?.color ?? "#9b9a97";
  const hasHistory = rule.priceHistory.length > 1;

  async function remove() {
    const res = await deleteRecurring(rule.id);
    if (res.ok) {
      toast.success("Removed");
      onRemoved(rule.id);
      window.dispatchEvent(new Event("forecast-changed"));
      router.refresh();
    } else toast.error(res.error);
  }

  if (editing) {
    return (
      <div className="bg-muted/30 p-4">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            Edit {rule.note || cat?.name || "recurring"}
          </span>
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={() => setEditing(false)}
            aria-label="Cancel edit"
          >
            <X className="size-3.5" />
          </Button>
        </div>
        <RecurringForm
          accounts={accounts}
          categories={categories}
          editing={rule}
          onSaved={(r) => {
            onUpdated(r);
            setEditing(false);
            setShowHistory(true);
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  const isEmi = rule.type === "expense" && rule.commitmentType === "emi";
  const plan = isEmi ? emiPlan(rule) : null;
  const ended = !isActive(rule, todayISO());

  // The schedule is the point of this row — give it a full-width line that can
  // never be squeezed out by the amount + actions, plus a countdown that turns
  // amber as the charge gets close.
  const daysUntil = differenceInCalendarDays(
    parseISO(rule.nextDate),
    new Date(),
  );
  const due =
    daysUntil < 0
      ? { label: "overdue", tone: "text-negative font-medium" }
      : daysUntil === 0
        ? {
            label: "due today",
            tone: "text-amber-600 dark:text-amber-400 font-medium",
          }
        : daysUntil === 1
          ? {
              label: "due tomorrow",
              tone: "text-amber-600 dark:text-amber-400 font-medium",
            }
          : { label: `in ${daysUntil} days`, tone: "text-muted-foreground" };

  return (
    <div className="px-4 py-3 transition-colors hover:bg-muted/30">
      <div className="flex items-center gap-2.5">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-lg"
          style={{ backgroundColor: `${color}22`, color }}
        >
          <Icon name={cat?.icon ?? "tag"} size={15} />
        </span>
        <button
          type="button"
          onClick={() => hasHistory && setShowHistory((v) => !v)}
          className={cn(
            "min-w-0 flex-1 text-left",
            hasHistory && "cursor-pointer",
          )}
          aria-label={hasHistory ? "Show price history" : undefined}
        >
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium">
              {rule.note || cat?.name || "Recurring"}
            </span>
            {rule.alertsEnabled && (
              <Bell
                className="size-3 shrink-0 text-amber-500"
                aria-label="Alerts on"
              />
            )}
            {hasHistory && (
              <History
                className="size-3 shrink-0 text-muted-foreground"
                aria-label="Price has changed"
              />
            )}
          </div>
        </button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${rule.note || cat?.name || "item"}`}
        >
          <Pencil className="size-3.5" />
        </Button>
        <ConfirmDialog
          trigger={
            <Button size="icon-sm" variant="ghost" aria-label="Delete">
              <Trash2 className="size-3.5" />
            </Button>
          }
          title={`Delete ${rule.note || cat?.name || "this item"}?`}
          description="Entries already added stay in your activity."
          onConfirm={remove}
        />
      </div>

      {!!rule.tags?.length && (
        <div className="mt-1.5 flex flex-wrap gap-1.5 pl-12" aria-label="Tags">
          {rule.tags.map((tag) => (
            <span key={tag.id} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs">
              <span className="size-1.5 rounded-full" style={{ backgroundColor: tag.color }} aria-hidden />{tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-1 flex items-baseline justify-between gap-3 pl-12 text-xs">
        <span className="min-w-0 text-muted-foreground">
          {repeatLabel(rule.frequency)}{ended ? ", finished" : <>, next{" "}
          <span className="font-medium text-foreground">{format(parseISO(rule.nextDate), "EEE d MMM")}</span>{" "}
          <span className={cn("whitespace-nowrap", due.tone)}>({due.label})</span></>}
          {!rule.autoPost && <span className="block">{rule.type === "income" ? "You add it when it arrives" : "Amount varies: you log it when it arrives"}</span>}
        </span>
        <span className={cn("amount shrink-0 text-sm font-semibold", rule.type === "income" ? "text-positive" : "text-foreground")}>
          {rule.type === "income" ? "+" : "−"}
          {money(rule.amount)}
          {!rule.autoPost && <span className="ml-0.5 text-xs font-normal text-muted-foreground">est.</span>}
        </span>
      </div>

      {plan && <div className="sm:pl-12"><EmiProgress plan={plan} name={rule.note || cat?.name || "Instalment"} /></div>}
      {isEmi && !plan && (
        <button type="button" onClick={() => setEditing(true)} className="text-link mt-1 min-h-11 text-left text-xs sm:ml-12 sm:min-h-0">
          Add the amount, interest and months to see what is paid and what is left
        </button>
      )}

      {showHistory && hasHistory && (
        <div className="mt-2 space-y-1 border-t pt-2">
          <div className="text-xs font-medium text-muted-foreground">
            Price history
          </div>
          {[...rule.priceHistory].reverse().map((h, i) => (
            <div
              key={`${h.at}-${i}`}
              className="flex items-center justify-between text-xs"
            >
              <span className="amount font-medium">
                {money(h.amount)}
                {i === 0 && (
                  <span className="ml-1.5 rounded bg-muted px-1 text-[10px] font-normal text-muted-foreground">
                    current
                  </span>
                )}
              </span>
              <span className="text-muted-foreground">
                from {format(parseISO(h.at), "d MMM yyyy")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
