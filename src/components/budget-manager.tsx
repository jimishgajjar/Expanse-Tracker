"use client";

import { useEffect, useId, useState, useTransition, type ReactElement } from "react";
import { budgetSuggestions, type BudgetSuggestion } from "@/lib/budget-suggestions";
import { useFormat } from "./settings-provider";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormError } from "./form-error";
import { parseBudgetInput } from "@/lib/budget-input";
import { Gauge } from "lucide-react";
import { ManagerPanel } from "./manager-panel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { deleteBudget, setBudget } from "@/lib/actions";
import type { BudgetProgressDTO, CategoryDTO } from "@/lib/queries";

export function BudgetManager({
  budgets,
  categories,
  trigger,
}: {
  budgets: BudgetProgressDTO[];
  categories: CategoryDTO[];
  trigger: ReactElement;
}) {
  return (
    <ManagerPanel trigger={trigger} title="Monthly budgets" icon={Gauge}
      description="Set a monthly limit for each expense category. Each category saves separately.">
      <BudgetList budgets={budgets} categories={categories} />
    </ManagerPanel>
  );
}

/** Mounted when the panel opens, so suggestions are fetched only when someone looks. */
function BudgetList({ budgets, categories }: { budgets: BudgetProgressDTO[]; categories: CategoryDTO[] }) {
  const [suggestions, setSuggestions] = useState<Map<string, BudgetSuggestion> | null>(null);
  useEffect(() => {
    let live = true;
    budgetSuggestions()
      .then((rows) => { if (live) setSuggestions(new Map(rows.map((r) => [r.categoryId, r]))); })
      .catch(() => { if (live) setSuggestions(new Map()); });
    return () => { live = false; };
  }, []);
  const current: Record<string, number> = {};
  budgets.forEach((b) => (current[b.categoryId] = b.budget));
  // Busiest categories first: that is where a limit makes the most difference.
  const expenseCats = categories
    .filter((c) => c.kind === "expense")
    .sort((a, b) => (suggestions?.get(b.id)?.average ?? 0) - (suggestions?.get(a.id)?.average ?? 0));

  return (
      <>
        <p className="text-xs text-muted-foreground">
          Suggestions use your average spending over the last three full months, rounded up. Nothing changes until you press Save. Clear an amount and select Remove to delete its limit.
        </p>
        {suggestions && (
          <BudgetSetup
            key={budgets.length}
            rows={expenseCats
              .filter((c) => current[c.id] == null)
              .map((c) => ({ category: c, suggestion: suggestions.get(c.id) }))
              .filter((r): r is { category: CategoryDTO; suggestion: BudgetSuggestion } => !!r.suggestion && r.suggestion.suggested > 0 && r.suggestion.months >= 2)}
          />
        )}
        <div className="space-y-3">
          {expenseCats.map((c) => (
            <BudgetRow
              key={`${c.id}:${current[c.id] ?? ""}`}
              category={c}
              amount={current[c.id]}
              suggestion={suggestions?.get(c.id)}
            />
          ))}
          {expenseCats.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Add an expense category first.
            </p>
          )}
        </div>
      </>
  );
}

/** One category's monthly limit: type an amount to set it, clear it to remove it. */
export function BudgetRow({
  category,
  amount,
  suggestion,
  onSaved,
  bare = false,
}: {
  category: CategoryDTO;
  amount?: number;
  suggestion?: BudgetSuggestion;
  onSaved?: () => void;
  /** Already inside a panel naming the category, so skip the frame. */
  bare?: boolean;
}) {
  const router = useRouter();
  const { money } = useFormat();
  const id = useId();
  const [error, setError] = useState("");
  const initial = amount != null ? String(amount) : "";
  const [val, setVal] = useState(initial);
  const [pending, start] = useTransition();

  function save() {
    if (pending || val.trim() === initial.trim()) return;
    const parsed = parseBudgetInput(val);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError("");
    start(async () => {
      const res =
        parsed.amount === null
          ? await deleteBudget(category.id)
          : await setBudget({ categoryId: category.id, amount: parsed.amount });
      if (res.ok) {
        toast.success(parsed.amount === null ? "Limit removed" : "Limit saved");
        router.refresh();
        onSaved?.();
      } else setError(res.error);
    });
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className={bare ? "space-y-3 text-left" : "space-y-3 rounded-xl border p-4"}
    >
      <label
        htmlFor={id}
        className="flex items-center gap-2.5 text-sm font-medium"
      >
        <span
          className="grid size-8 shrink-0 place-items-center rounded-lg"
          style={{
            backgroundColor: `${category.color}22`,
            color: category.color,
          }}
        >
          <Icon name={category.icon} size={15} />
        </span>
        {bare ? `Monthly limit for ${category.name}` : category.name}
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          // Keep invalid input visible: number inputs turn e.g. "1e" into an
          // empty value, which would be mistaken for an explicit removal.
          type="text"
          inputMode="decimal"
          value={val}
          disabled={pending}
          onChange={(e) => {
            setVal(e.target.value);
            setError("");
          }}
          placeholder="No limit"
          className="min-h-11 flex-1"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <Button
          type="submit"
          variant="outline"
          className="min-h-11 min-w-20"
          disabled={pending || val.trim() === initial.trim()}
        >
          {pending
            ? "Saving…"
            : !val.trim() && amount != null
              ? "Remove"
              : "Save"}
        </Button>
      </div>
      {suggestion && suggestion.suggested > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="amount">
            3-month average {money(suggestion.average)} · highest month {money(suggestion.peak)}
            {suggestion.months < 3 && ` · spent in ${suggestion.months} of 3 months`}
          </span>
          {String(suggestion.suggested) !== val.trim() && (
            <button
              type="button"
              disabled={pending}
              onClick={() => { setVal(String(suggestion.suggested)); setError(""); }}
              className="rounded-md bg-brand/10 px-2 py-1 font-medium text-brand hover:bg-brand/15"
            >
              Use {money(suggestion.suggested)}
            </button>
          )}
        </p>
      )}
      <div id={`${id}-error`}>
        <FormError>{error}</FormError>
      </div>
    </form>
  );
}

/**
 * One step to budget every category that has regular spending but no limit yet. Each row
 * starts ticked with its suggested amount; nothing is saved until the button is pressed.
 */
function BudgetSetup({ rows }: { rows: { category: CategoryDTO; suggestion: BudgetSuggestion }[] }) {
  const router = useRouter();
  const { money } = useFormat();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.category.id, String(r.suggestion.suggested)])),
  );
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!rows.length) return null;
  const chosen = rows.filter((r) => picked[r.category.id] !== undefined);

  function saveAll() {
    setError("");
    const parsed = chosen.map((r) => ({ r, p: parseBudgetInput(picked[r.category.id] ?? "") }));
    const bad = parsed.find(({ p }) => !p.ok || p.amount === null);
    if (bad) { setError(`Check the amount for ${bad.r.category.name}.`); return; }
    start(async () => {
      let saved = 0;
      for (const { r, p } of parsed) {
        if (!p.ok || p.amount === null) continue;
        const res = await setBudget({ categoryId: r.category.id, amount: p.amount });
        if (!res.ok) { setError(`${r.category.name}: ${res.error}`); break; }
        saved += 1;
      }
      if (saved) {
        toast.success(`${saved} ${saved === 1 ? "budget" : "budgets"} saved`);
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand/5 p-4">
        <p className="text-sm">
          <span className="font-medium">{rows.length} {rows.length === 1 ? "category has" : "categories have"} regular spending but no budget.</span>{" "}
          <span className="text-muted-foreground">Set them up from your last three months in one step.</span>
        </p>
        <Button type="button" size="sm" onClick={() => setOpen(true)}>Review suggested budgets</Button>
      </div>
    );
  }
  return (
    <section aria-labelledby="budget-setup" className="rounded-xl border border-brand/30 bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 id="budget-setup" className="text-sm font-semibold">Suggested budgets</h3>
        <p className="text-xs text-muted-foreground">Untick any you don&apos;t want, or change an amount. Nothing is saved until you press Save.</p>
      </div>
      <div className="divide-y divide-border">
        {rows.map(({ category, suggestion }) => {
          const on = picked[category.id] !== undefined;
          return (
            <div key={category.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <input
                type="checkbox"
                checked={on}
                aria-label={`Budget ${category.name}`}
                onChange={(e) => setPicked((p) => {
                  const next = { ...p };
                  if (e.target.checked) next[category.id] = String(suggestion.suggested); else delete next[category.id];
                  return next;
                })}
                className="size-4 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{category.name}</span>
                <span className="amount block text-xs text-muted-foreground">Average {money(suggestion.average)} a month, highest {money(suggestion.peak)}</span>
              </span>
              <Input
                type="text"
                inputMode="decimal"
                disabled={!on || pending}
                value={on ? picked[category.id] : ""}
                onChange={(e) => setPicked((p) => ({ ...p, [category.id]: e.target.value }))}
                aria-label={`${category.name} monthly budget`}
                className="h-9 w-28 text-right"
              />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">
        <FormError>{error}</FormError>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
        <Button type="button" size="sm" onClick={saveAll} disabled={pending || !chosen.length}>
          {pending ? "Saving…" : `Save ${chosen.length} ${chosen.length === 1 ? "budget" : "budgets"}`}
        </Button>
      </div>
    </section>
  );
}
