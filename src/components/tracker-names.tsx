"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormError } from "./form-error";
import { renameWorkspace } from "@/lib/actions";
import { isPersonalLedger } from "@/lib/household-access";
import type { WorkspaceSummary } from "@/lib/workspace";

/** Every tracker the person can open, with a way to rename the ones they own. */
export function TrackerNames({ workspaces, activeId, currentUserId }: { workspaces: WorkspaceSummary[]; activeId: string; currentUserId: string }) {
  return (
    <section aria-labelledby="tracker-names" className="dashboard-panel p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><Wallet className="size-4" aria-hidden /></span>
        <div>
          <h2 id="tracker-names" className="text-base font-semibold">Your trackers</h2>
          <p className="text-xs text-muted-foreground">Everyone who uses a tracker sees its name.</p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-border/60">
        {workspaces.map((w) => <TrackerRow key={w.id} tracker={w} open={w.id === activeId} own={w.ownerId === currentUserId} />)}
      </ul>
    </section>
  );
}

function TrackerRow({ tracker, open, own }: { tracker: WorkspaceSummary; open: boolean; own: boolean }) {
  const id = useId();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tracker.name);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const about = [
    isPersonalLedger(tracker.id) ? "Private, only you see it" : own ? "You own this" : tracker.role === "viewer" ? "Shared with you, view only" : "Shared with you",
    ...(open ? ["open now"] : []),
  ].join(", ");

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      try {
        const res = await renameWorkspace({ workspace: tracker.id, name });
        if (!res.ok) return setError(res.error);
        toast.success(`Renamed to ${res.name}`);
        setEditing(false);
        router.refresh();
      } catch { setError("Couldn't save. Check your connection and try again."); }
    });
  }

  if (editing) return (
    <li className="py-3">
      <form onSubmit={save} className="space-y-2">
        <label htmlFor={id} className="text-xs font-medium">New name for {tracker.name}</label>
        <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }} />
        <FormError>{error}</FormError>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={pending || !name.trim() || name.trim() === tracker.name}>{pending ? "Saving…" : "Save name"}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      </form>
    </li>
  );
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{tracker.name}</p>
        <p className="text-xs text-muted-foreground">{about}</p>
      </div>
      {own && <Button type="button" size="sm" variant="outline" aria-label={`Rename ${tracker.name}`}
        onClick={() => { setName(tracker.name); setError(""); setEditing(true); }}><Pencil className="size-3.5" /> Rename</Button>}
    </li>
  );
}
