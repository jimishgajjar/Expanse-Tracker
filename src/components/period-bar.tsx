"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "./ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  todayISO,
  canNavigate,
  RANGE_LABELS,
  RANGE_TYPES,
  shiftAnchor,
  type RangeType,
} from "@/lib/dates";

export function PeriodBar({
  rangeType,
  anchor,
  rangeLabel,
}: {
  rangeType: RangeType;
  anchor: string;
  rangeLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  function push(updates: Record<string, string>) {
    const p = new URLSearchParams(sp?.toString() ?? "");
    for (const [k, v] of Object.entries(updates)) p.set(k, v);
    router.push(`${pathname}?${p.toString()}`, { scroll: false });
  }

  return (
    <div className="period-toolbar flex min-w-0 flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {/* Segmented Range Switcher */}
      <div className="flex min-w-0 rounded-full bg-card p-1">
        {RANGE_TYPES.map((rt) => {
          const isActive = rangeType === rt;
          return (
            <button
              key={rt}
              type="button"
              onClick={() => push({ range: rt })}
              aria-pressed={isActive}
              className={cn(
                "min-h-10 flex-auto rounded-full px-1.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-8 sm:flex-none sm:px-3.5 focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.98] disabled:opacity-50",
                isActive
                  ? "bg-mint text-mint-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {RANGE_LABELS[rt]}
            </button>
          );
        })}
      </div>

      {/* Date Navigation & Presets */}
      <div className="flex items-center justify-between gap-1 rounded-full bg-card p-1 sm:justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-full hover:bg-muted sm:size-8"
                aria-label="Choose a date preset"
              />
            }
          >
            <CalendarDays className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-44 [&_[role=menuitem]]:min-h-10"
          >
            <DropdownMenuItem
              onClick={() => push({ range: "day", date: todayISO() })}
            >
              Today
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => push({ range: "week", date: todayISO() })}
            >
              This week
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => push({ range: "month", date: todayISO() })}
            >
              This month
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                push({
                  range: "month",
                  date: shiftAnchor("month", todayISO(), -1),
                })
              }
            >
              Last month
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => push({ range: "year", date: todayISO() })}
            >
              This year
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => push({ range: "all", date: todayISO() })}
            >
              All time
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          size="icon-sm"
          variant="ghost"
          className="size-9 rounded-full hover:bg-muted sm:size-8"
          disabled={!canNavigate(rangeType)}
          onClick={() => push({ date: shiftAnchor(rangeType, anchor, -1) })}
          aria-label="Previous period"
        >
          <ChevronLeft className="size-4" />
        </Button>

        <span className="min-w-0 flex-1 text-center sm:min-w-[9rem] px-2 text-sm font-semibold text-foreground">
          {rangeLabel}
        </span>

        <Button
          size="icon-sm"
          variant="ghost"
          className="size-9 rounded-full hover:bg-muted sm:size-8"
          disabled={!canNavigate(rangeType)}
          onClick={() => push({ date: shiftAnchor(rangeType, anchor, 1) })}
          aria-label="Next period"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
