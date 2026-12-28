"use client";

import { useSyncExternalStore, useTransition } from "react";
import { UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reopenTracker } from "@/components/workspace-switcher";
import { switchWorkspace } from "@/lib/actions";
import type { SharedTracker } from "@/lib/shared-tracker";

const key = (id: string) => `shared-tracker-seen:${id}`;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function seen(id: string) {
  try { return localStorage.getItem(key(id)) === "1"; } catch { return false; }
}

/** Somebody shared their tracker, but the person is looking at their own. */
export function SharedTrackerBanner({ tracker }: { tracker: SharedTracker }) {
  const hidden = useSyncExternalStore(subscribe, () => seen(tracker.id), () => false);
  const [pending, start] = useTransition();
  if (hidden) return null;

  function open() {
    start(async () => {
      const res = await switchWorkspace(tracker.id);
      if (res.ok) reopenTracker("/");
      else toast.error(res.error);
    });
  }
  function dismiss() {
    try { localStorage.setItem(key(tracker.id), "1"); } catch { /* storage can be disabled */ }
    listeners.forEach((fn) => fn());
  }

  return (
    <section aria-label="Shared with you" className="dashboard-panel flex items-center gap-3 p-3 sm:p-4">
      <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand sm:grid"><UsersRound className="size-4" aria-hidden /></span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold break-words">{tracker.name} was shared with you</p>
        <p className="text-muted-foreground">You&apos;re looking at your own tracker now.</p>
      </div>
      <Button size="sm" className="shrink-0" onClick={open} disabled={pending}>{pending ? "Opening…" : "Open"}</Button>
      <Button size="icon-sm" variant="ghost" className="shrink-0" onClick={dismiss} aria-label="Dismiss"><X className="size-3.5" /></Button>
    </section>
  );
}
