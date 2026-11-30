"use client";

import { useState, useTransition, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Plus, Trash2, Handshake } from "lucide-react";
import Link from "next/link";
import { ManagerPanel, PanelCreate } from "./manager-panel";
import { ToolEmpty, ToolPage, ToolSection, ToolSummary } from "./tool-page";
import { ReimbursementDialog, SettlementHistory } from "./reimbursement-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useFormat } from "@/components/settings-provider";
import { createSplit, deleteSplit, settleUp } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { SplitData } from "@/lib/queries";

type Member = { id: string; name: string };

export function SplitManager({
  trigger,
  defaultOpen = false,
  data,
  canEdit = true,
}: {
  trigger: ReactElement;
  defaultOpen?: boolean;
  data: SplitData;
  canEdit?: boolean;
}) {
  const { money } = useFormat();
  const { meId, otherMembers } = data;

  const owedToMe = data.balances.filter((b) => b.net > 0).reduce((sum, b) => sum + b.net, 0);
  const iOwe = data.balances.filter((b) => b.net < 0).reduce((sum, b) => sum - b.net, 0);
  const alone = otherMembers.length === 0 && data.splits.length === 0;

  return (
    <ManagerPanel
      defaultOpen={defaultOpen}
      trigger={trigger}
      title="Shared expenses"
      icon={Handshake}
      description="See who owes whom, record shared costs, and settle up."
    >
      <ToolPage
        summary={!alone && (
          <ToolSummary
            items={[
              { label: "Owed to you", value: money(owedToMe), tone: owedToMe > 0 ? "positive" : undefined, hint: owedToMe > 0 ? "Waiting to be paid back" : "Nobody owes you" },
              { label: "You owe", value: money(iOwe), tone: iOwe > 0 ? "negative" : undefined, hint: iOwe > 0 ? "To pay back" : "You owe nobody" },
              { label: "Open items", value: String(data.splits.length), hint: data.splits.length ? "Not yet settled" : "All settled" },
            ]}
          />
        )}
        main={
          alone ? (
            <ToolEmpty title="Shared expenses need a second person">
              Invite your partner to this tracker, then record who paid for what and settle up when you are ready.{" "}
              <Link href="/?tab=members" className="text-link">Invite someone</Link>
            </ToolEmpty>
          ) : (
            <>
              <ToolSection title="Balances">
                {data.balances.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground">You are all square. Nobody owes anything right now.</p>}
                {data.balances.map((b) => (
                  <div key={b.userId} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold" aria-hidden>{b.name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">
                        {b.net > 0 ? <><span className="font-medium">{b.name}</span> owes you</> : <>You owe <span className="font-medium">{b.name}</span></>}
                      </p>
                      <p className={cn("amount text-lg font-semibold", b.net > 0 ? "text-positive" : "text-negative")}>{money(Math.abs(b.net))}</p>
                    </div>
                    {canEdit && (!data.reimbursementWorkspace || otherMembers.some((member) => member.id === b.userId)) && (data.reimbursementWorkspace
                      ? <ReimbursementDialog workspace={data.reimbursementWorkspace} peer={b.userId} name={b.name} />
                      : <SettleButton userId={b.userId} name={b.name} />)}
                  </div>
                ))}
              </ToolSection>
              {data.splits.length > 0 && (
                <ToolSection title={`Open items (${data.splits.length})`} meta={money(data.splits.reduce((sum, x) => sum + x.amount, 0))}>
                  {data.splits.map((x) => (
                    <SplitRow canEdit={canEdit} key={x.id} split={x} meId={meId} otherMembers={otherMembers} />
                  ))}
                </ToolSection>
              )}
              {data.reimbursementWorkspace && data.settlements && <SettlementHistory workspace={data.reimbursementWorkspace} rows={data.settlements} canEdit={canEdit} />}
            </>
          )
        }
        aside={canEdit && otherMembers.length > 0 && (
          <PanelCreate title="Add a shared expense" defaultOpen={data.splits.length === 0}>
            <AddForm meId={meId} otherMembers={otherMembers} />
          </PanelCreate>
        )}
      />
    </ManagerPanel>
  );
}

function SettleButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  async function settle() {
    const res = await settleUp(userId);
    if (res.ok) {
      toast.success(`Settled up with ${name}`);
      router.refresh();
    } else toast.error(res.error);
  }
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="outline">
          <Check className="size-3.5" /> Settle up
        </Button>
      }
      title={`Settle up with ${name}?`}
      description="Marks all open items between you two as settled."
      confirmLabel="Settle up"
      onConfirm={settle}
    />
  );
}

const SHARES = [50, 60, 70] as const;
const RATIO_KEY = "split-ratio";

/**
 * Record a shared cost the way it happens: the total, who paid, and how you split it.
 * The amount owed is worked out from that; "owed" mode keeps the old direct entry.
 */
function AddForm({
  meId,
  otherMembers,
}: {
  meId: string;
  otherMembers: Member[];
}) {
  const router = useRouter();
  const { money } = useFormat();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [total, setTotal] = useState("");
  const [otherId, setOtherId] = useState(otherMembers[0]?.id ?? "");
  const [paidBy, setPaidBy] = useState<"me" | "them">("me");
  // My share of the cost, in percent. Remembered on this device for next time.
  const [myShare, setMyShare] = useState<number>(() => {
    try { const v = Number(typeof window === "undefined" ? 50 : localStorage.getItem(RATIO_KEY)); return v >= 0 && v <= 100 && v ? v : 50; } catch { return 50; }
  });
  const otherName = otherMembers.find((m) => m.id === otherId)?.name ?? "them";
  const cost = Number(total);
  // Whoever didn't pay owes the payer their own share.
  const owed = cost > 0 ? Math.round(cost * (paidBy === "me" ? 100 - myShare : myShare)) / 100 : 0;
  const custom = !SHARES.includes(myShare as (typeof SHARES)[number]) && !SHARES.includes((100 - myShare) as (typeof SHARES)[number]);

  function pickShare(v: number) {
    setMyShare(v);
    try { localStorage.setItem(RATIO_KEY, String(v)); } catch { /* storage unavailable */ }
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!(owed > 0) || !otherId) return;
    start(async () => {
      const res = await createSplit({
        note: note.trim() || "Shared expense",
        amount: owed,
        creditorId: paidBy === "me" ? meId : otherId,
        debtorId: paidBy === "me" ? otherId : meId,
      });
      if (res.ok) {
        toast.success(paidBy === "me" ? `${otherName} owes you ${money(owed)}` : `You owe ${otherName} ${money(owed)}`);
        setNote("");
        setTotal("");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <form onSubmit={add} className="space-y-4 rounded-xl border bg-card p-4">
      <label className="grid gap-1.5 text-xs font-medium">
        What was it for?
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example, groceries at Costco" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1.5 text-xs font-medium">
          Total cost
          <Input type="number" min="0.01" step="0.01" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0.00" required />
        </label>
        <div className="grid gap-1.5 text-xs font-medium">
          Shared with
          {otherMembers.length > 1 ? (
            <Select value={otherId} onValueChange={(v) => setOtherId(v as string)} items={otherMembers.map((m) => ({ value: m.id, label: m.name }))}>
              <SelectTrigger aria-label="Shared with" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {otherMembers.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <div className="flex min-h-10 items-center truncate rounded-lg border px-2.5 text-sm text-muted-foreground">{otherName}</div>
          )}
        </div>
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-xs font-medium">Who paid?</legend>
        <div className="segmented w-full [&>button]:flex-1 [&>button]:justify-center">
          <button type="button" aria-pressed={paidBy === "me"} onClick={() => setPaidBy("me")}>I paid</button>
          <button type="button" aria-pressed={paidBy === "them"} onClick={() => setPaidBy("them")}>{otherName} paid</button>
        </div>
      </fieldset>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-xs font-medium">How do you split it? (your share first)</legend>
        <div className="segmented w-full [&>button]:flex-1 [&>button]:justify-center">
          {[50, 60, 40, 70, 30].map((v) => (
            <button key={v} type="button" aria-pressed={myShare === v} onClick={() => pickShare(v)}>{v}/{100 - v}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Or your share
          <Input type="number" min="0" max="100" step="1" value={myShare} onChange={(e) => pickShare(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} className={cn("h-9 w-20", custom && "border-brand")} aria-label="Your share in percent" />
          %
        </label>
      </fieldset>
      <p className="rounded-lg bg-muted/60 p-2.5 text-sm" aria-live="polite">
        {owed > 0
          ? paidBy === "me"
            ? <>{otherName} owes you <span className="amount font-semibold">{money(owed)}</span> ({100 - myShare}% of {money(cost)}).</>
            : <>You owe {otherName} <span className="amount font-semibold">{money(owed)}</span> ({myShare}% of {money(cost)}).</>
          : "Enter the total to see who owes what."}
      </p>
      <Button type="submit" size="sm" className="w-full" disabled={pending || !(owed > 0)}>
        <Plus className="size-4" /> Add shared expense
      </Button>
    </form>
  );
}

function SplitRow({
  split,
  meId,
  otherMembers,
  canEdit,
}: {
  canEdit: boolean;
  split: SplitData["splits"][number];
  meId: string;
  otherMembers: Member[];
}) {
  const router = useRouter();
  const { money } = useFormat();
  const nameOf = (id: string) =>
    id === meId
      ? "You"
      : (otherMembers.find((m) => m.id === id)?.name ?? "Member");
  async function remove() {
    const res = await deleteSplit(split.id);
    if (res.ok) router.refresh();
    else toast.error(res.error);
  }
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{split.note || "Shared expense"}</div>
        <div className="text-xs text-muted-foreground">
          {nameOf(split.debtorId)} {split.debtorId === meId ? "owe" : "owes"} {nameOf(split.creditorId) === "You" ? "you" : nameOf(split.creditorId)}
        </div>
      </div>
      <span className="amount shrink-0 text-sm font-medium">
        {money(split.amount)}
      </span>
      {canEdit && (
        <ConfirmDialog
          trigger={
            <Button size="icon-sm" variant="ghost" aria-label="Delete">
              <Trash2 className="size-3.5" />
            </Button>
          }
          title="Remove this item?"
          onConfirm={remove}
        />
      )}
    </div>
  );
}
