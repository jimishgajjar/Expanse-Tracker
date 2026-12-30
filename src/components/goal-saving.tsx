"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { allocateToGoal, loadGoalPlan } from "@/lib/monthly-planning-actions";
import type { GoalPlan } from "@/lib/goal-plan";
import type { GoalPace, PaydayStep } from "@/lib/goal-pace";
import { shortDay } from "@/lib/dates";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useFormat } from "./settings-provider";
import { useTrackerReady } from "./tracker-boundary";
import { cn } from "@/lib/utils";

/** Goal pace, payday steps and account balances. Stays null when planning isn't available or can't be read. */
export function useGoalPlan(workspace: string, active = true) {
  const ready = useTrackerReady();
  const [plan, setPlan] = useState<GoalPlan | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const changed = () => setVersion((v) => v + 1);
    window.addEventListener("ledger-changed", changed);
    return () => window.removeEventListener("ledger-changed", changed);
  }, []);
  useEffect(() => {
    if (!active || !ready) return;
    let live = true;
    loadGoalPlan(workspace).then((r) => { if (live) setPlan(r.ok ? r.value : null); }).catch(() => { if (live) setPlan(null); });
    return () => { live = false; };
  }, [workspace, active, ready, version]);
  return plan;
}

/** Sends one change. The same id is reused if the person tries again, so a lost reply can't count twice. */
function useSetAside(workspace: string) {
  const router = useRouter();
  const request = useRef({ key: "", id: "" });
  const [busy, setBusy] = useState(false);
  async function send(input: { account: string; goal: string; amount: number; release: boolean }) {
    const key = JSON.stringify(input);
    if (request.current.key !== key) request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    try {
      const res = await allocateToGoal(workspace, { ...input, amount: input.amount.toFixed(2), id: request.current.id });
      if (!res.ok) { toast.error(res.error); return false; }
      request.current = { key: "", id: "" };
      window.dispatchEvent(new Event("ledger-changed"));
      router.refresh();
      return true;
    } catch {
      toast.error("Couldn’t confirm the change. Check the goal before trying again.");
      return false;
    } finally { setBusy(false); }
  }
  return { send, busy };
}

const laterKey = (workspace: string, pay: string) => `payday-later:${workspace}:${pay}`;
const putOff = (workspace: string, pay: string) => { try { return localStorage.getItem(laterKey(workspace, pay)) === "1"; } catch { return false; } };

/** Asks to set money aside when pay has just arrived. Shows nothing on any other day. */
export function PaydayPrompt({ workspace, plan }: { workspace: string; plan: GoalPlan | null }) {
  const [, rerender] = useState(0);
  const steps = plan?.steps.filter((s) => !putOff(workspace, s.pay)) ?? [];
  if (!steps.length) return null;
  return (
    <section aria-label="Payday savings" className="dashboard-panel divide-y divide-border/60 px-4 sm:px-5">
      {steps.map((s) => (
        <PaydayRow key={s.pay} workspace={workspace} step={s}
          onLater={() => { try { localStorage.setItem(laterKey(workspace, s.pay), "1"); } catch { /* asks again next time */ } rerender((n) => n + 1); }} />
      ))}
    </section>
  );
}
function PaydayRow({ workspace, step, onLater }: { workspace: string; step: PaydayStep; onLater: () => void }) {
  const { money } = useFormat();
  const { send, busy } = useSetAside(workspace);
  const [amount, setAmount] = useState(String(step.suggested));
  const n = Number(amount);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (await send({ account: step.account, goal: step.goal, amount: n, release: false })) toast.success(`${money(n)} set aside for ${step.goalName}`);
  }
  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-mint text-mint-foreground"><PiggyBank className="size-[18px]" aria-hidden /></span>
      <div className="min-w-48 flex-1">
        <p className="text-sm font-semibold">Pay arrived. Set some aside for {step.goalName}?</p>
        <p className="text-xs text-muted-foreground">{money(step.received)} into {step.accountName} on {shortDay(step.date)}. {money(step.free)} is free there.</p>
      </div>
      <div className="flex items-center gap-2">
        <Input aria-label={`Amount to set aside from ${step.accountName}`} type="number" min="0.01" max={step.free} step="0.01" inputMode="decimal" required className="h-9 w-28" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Button type="submit" size="sm" disabled={busy || !(n > 0)}>Set aside</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onLater}>Not now</Button>
      </div>
    </form>
  );
}

/** One plain sentence on whether the goal will be reached in time. */
export function GoalPaceLine({ pace, basis }: { pace?: GoalPace; basis: GoalPlan["basis"] }) {
  const { money } = useFormat();
  if (!pace || pace.status === "done" || pace.status === "undated") return null;
  if (pace.status === "late") return <p className="mt-2 text-xs font-medium text-negative">The target date has passed with {money(pace.gap)} still to save.</p>;
  const short = pace.status === "short";
  const Icon = short ? TrendingDown : TrendingUp;
  return (
    <div className="mt-2 text-xs">
      {pace.status !== "unknown" && (
        <p className={cn("flex items-center gap-1.5 font-semibold", short ? "text-negative" : "text-positive")}>
          <Icon className="size-3.5" aria-hidden /> {short ? `${money(pace.short)} a month short` : "On track"}
        </p>
      )}
      <p className="mt-0.5 text-muted-foreground">
        Needs {money(pace.monthly ?? 0)} a month.{" "}
        {basis
          ? <>Your regular pay is about {money(basis.pay)} a month and {basis.from === "limits" ? "your category limits add up to" : "you usually spend"} {money(basis.spending)}.</>
          : "Once your tracker has three regular paydays, you’ll see here if you’re on track."}
      </p>
    </div>
  );
}

/** Set money aside for a goal from an account, or take it back. */
export function SetAsideForm({ workspace, plan, goal, goalName, onDone }: { workspace: string; plan: GoalPlan; goal: string; goalName: string; onDone: () => void }) {
  const { money } = useFormat();
  const { send, busy } = useSetAside(workspace);
  const id = useId();
  const [release, setRelease] = useState(false);
  const heldIn = (account: string) => plan.held.find((h) => h.goal === goal && h.account === account)?.amount ?? 0;
  const choices = release ? plan.accounts.filter((a) => heldIn(a.id) > 0) : plan.accounts;
  const [picked, setPicked] = useState("");
  const account = choices.find((a) => a.id === picked) ?? [...choices].sort((a, b) => b.free - a.free)[0];
  const [amount, setAmount] = useState("");
  const n = Number(amount);
  const most = account ? (release ? heldIn(account.id) : Math.max(0, account.free)) : 0;
  const anyHeld = plan.accounts.some((a) => heldIn(a.id) > 0);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!account) return;
    if (await send({ account: account.id, goal, amount: n, release })) {
      toast.success(release ? `${money(n)} is free to spend again` : `${money(n)} set aside for ${goalName}`);
      onDone();
    }
  }
  if (!plan.accounts.length) return <p className="mt-3 text-xs text-muted-foreground">Add a bank or cash account first, so there is somewhere to set money aside from.</p>;
  return (
    <form onSubmit={save} className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-3">
      {anyHeld && (
        <div className="flex gap-1.5" role="group" aria-label="What to do">
          {[false, true].map((r) => (
            <button key={String(r)} type="button" aria-pressed={release === r} onClick={() => setRelease(r)}
              className="min-h-8 rounded-full border border-border px-3 text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:border-brand/50 aria-pressed:bg-brand/10 aria-pressed:text-brand">
              {r ? "Take back" : "Set aside"}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-xs font-medium" htmlFor={id + "a"}>Account
          <select id={id + "a"} value={account?.id ?? ""} onChange={(e) => setPicked(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
            {choices.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium" htmlFor={id + "n"}>Amount
          <Input id={id + "n"} type="number" min="0.01" max={most} step="0.01" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="h-9" />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{money(most)} {release ? "set aside there" : "free there"}. No real money moves.</p>
        <Button type="submit" size="sm" disabled={busy || !(n > 0) || n > most}>{release ? "Take back" : "Set aside"}</Button>
      </div>
    </form>
  );
}
