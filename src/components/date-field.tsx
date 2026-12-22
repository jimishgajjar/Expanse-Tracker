"use client";

import { useSettings } from "./settings-provider";
import { weekStartOf } from "@/lib/regions";
import { useId, useState } from "react";
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, isValid,
  parseISO, startOfMonth, startOfWeek, subMonths,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const parse = (v: string | undefined) => {
  if (!v) return null;
  const d = parseISO(v);
  return isValid(d) ? d : null;
};

/**
 * The app's one date control: looks like the other inputs, opens a calendar, and keeps the
 * value as "yyyy-MM-dd". Optional dates can be cleared. `name` submits the value with a form.
 */
export function DateField({
  value,
  onChange,
  id,
  name,
  min,
  max,
  placeholder = "Pick a date",
  clearable = false,
  disabled = false,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  name?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const fallbackId = useId();
  const selected = parse(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Date>(selected ?? new Date());
  const lo = parse(min);
  const hi = parse(max);
  const outside = (d: Date) => (lo && iso(d) < iso(lo)) || (hi && iso(d) > iso(hi));
  // Weeks start on the day the tracker's country starts them.
  const weekStartsOn = weekStartOf(useSettings().locale);
  const start = startOfWeek(startOfMonth(view), { weekStartsOn });
  const days = eachDayOfInterval({ start, end: endOfWeek(endOfMonth(view), { weekStartsOn }) });
  const today = new Date();

  function pick(d: Date) {
    onChange(iso(d));
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setView(selected ?? (lo && iso(today) < iso(lo) ? lo : today)); }}>
      {name && <input type="hidden" name={name} value={value} />}
      <PopoverTrigger
        render={<button type="button" id={id ?? fallbackId} disabled={disabled} />}
        aria-label={ariaLabel ? `${ariaLabel}: ${selected ? format(selected, "d MMMM yyyy") : "not set"}` : undefined}
        className={cn(
          "flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-left text-sm transition-colors outline-none",
          "hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
          className,
        )}
      >
        <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted-foreground")}>
          {selected ? format(selected, isSameDay(selected, today) ? "'Today', d MMM yyyy" : "EEE, d MMM yyyy") : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[19rem] space-y-3 rounded-xl p-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setView(subMonths(view, 1))} aria-label="Previous month" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-semibold">{format(view, "MMMM yyyy")}</span>
          <button type="button" onClick={() => setView(addMonths(view, 1))} aria-label="Next month" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground" aria-hidden>
          {days.slice(0, 7).map((d) => <span key={iso(d)}>{format(d, "EEEEEE")}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const isSel = selected && isSameDay(d, selected);
            const off = !!outside(d);
            return (
              <button
                key={iso(d)}
                type="button"
                disabled={off}
                onClick={() => pick(d)}
                aria-pressed={!!isSel}
                aria-label={format(d, "EEEE d MMMM yyyy")}
                className={cn(
                  "grid h-8 place-items-center rounded-md text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-30",
                  isSel ? "bg-primary font-semibold text-primary-foreground" : isSameMonth(d, view) ? "hover:bg-muted" : "text-muted-foreground/50 hover:bg-muted/60",
                  isToday(d) && !isSel && "font-semibold text-brand ring-1 ring-brand/40",
                )}
              >
                {format(d, "d")}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-border pt-2.5">
          <button type="button" disabled={!!outside(today)} onClick={() => pick(today)} className="rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-brand/10 disabled:opacity-40">
            Today
          </button>
          {clearable && value && (
            <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3" /> Clear date
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
