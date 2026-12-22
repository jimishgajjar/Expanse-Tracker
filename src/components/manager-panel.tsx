"use client";

import { createContext, use, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { ChevronDown, Plus, type LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Button } from "./ui/button";

/**
 * Inside a <ManagerPage>, a tool renders straight into the page: the page supplies
 * the title, so the panel shows only its body and no trigger.
 */
const InPage = createContext(false);
export function ManagerPage({ children }: { children: ReactNode }) {
  return <InPage value={true}>{children}</InPage>;
}
const WIDE = "(min-width: 80rem)";
function subscribeWide(onChange: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
/** Wide enough for the page's second column (the add form sits beside the list). */
function useWide() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
}

/** True when the tool is rendered as its own page rather than in a window. */
export function useInPage() {
  return use(InPage);
}

/**
 * Shared presentation only; each tool retains its existing actions and state.
 * On its own page it renders inline. Anywhere else it opens as a centred window,
 * never a side drawer.
 */
export function ManagerPanel({
  trigger,
  title,
  description,
  icon: Icon,
  children,
  open,
  defaultOpen,
  onOpenChange,
}: {
  trigger: ReactElement;
  title: ReactNode;
  description: ReactNode;
  icon: LucideIcon;
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  if (use(InPage)) {
    return <div className="manager-panel manager-panel-body manager-page min-w-0">{children}</div>;
  }
  return (
    <Dialog defaultOpen={defaultOpen} open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger} />
      <DialogContent className="manager-panel form-dialog flex max-h-[min(88dvh,760px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 gap-0 border-b border-border bg-card p-5 pr-14">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <DialogTitle className="break-words text-base font-semibold leading-tight">{title}</DialogTitle>
              <DialogDescription className="mt-1 text-xs leading-relaxed">{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="manager-panel-body min-h-0 min-w-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain bg-background p-4 sm:p-5">
          {children}
        </div>
        <div className="flex shrink-0 justify-end border-t border-border bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <DialogClose render={<Button type="button" variant="outline" className="min-h-11 min-w-20 sm:min-h-9" />}>
            Done
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PanelCreate({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const wide = useWide();
  if (use(InPage) && wide) {
    // On a wide page the form is always open: it is the page's second column, not a hidden extra.
    return (
      <section aria-label={title} className="rounded-[20px] border border-[var(--panel-edge)] bg-card">
        <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
          <Plus className="size-4 text-brand" aria-hidden />
          {title}
        </h2>
        <div className="p-4 [&>form]:space-y-4 [&>form]:border-0 [&>form]:bg-transparent [&>form]:p-0">{children}</div>
      </section>
    );
  }
  return (
    <details
      open={defaultOpen || undefined}
      className="group/create overflow-hidden rounded-[20px] border border-[var(--panel-edge)] bg-card"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-lg px-4 py-3 text-sm font-medium text-brand [&::-webkit-details-marker]:hidden">
        <Plus className="size-4 shrink-0" aria-hidden />
        {title}
        <ChevronDown
          className="ml-auto size-4 shrink-0 transition-transform group-open/create:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-border p-4 [&>form]:border-0 [&>form]:bg-transparent [&>form]:p-0">
        {children}
      </div>
    </details>
  );
}

export function PanelSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-[20px] border border-[var(--panel-edge)] bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}
