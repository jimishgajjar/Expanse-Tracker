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
    <div className="period-toolbar flex min-w-0 flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {/* Segmented Range Switcher */}
      <div className="segmented !grid min-w-0 grid-cols-3 sm:!inline-flex">
        {RANGE_TYPES.map((rt) => {
          const isActive = rangeType === rt;
          return (
            <button
              key={rt}
              type="button"
              onClick={() => push({ range: rt })}
              aria-pressed={isActive}
              className="active:scale-[0.98]"
            >
              {RANGE_LABELS[rt]}
            </button>
          );
        })}
      </div>

      {/* Date Navigation & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-1 sm:justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-10"
                aria-label="Choose a date preset"
              />
            }
          >
            <CalendarDays className="size-5 text-muted-foreground" />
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
          className="size-10"
          disabled={!canNavigate(rangeType)}
          onClick={() => push({ date: shiftAnchor(rangeType, anchor, -1) })}
          aria-label="Previous period"
        >
          <ChevronLeft className="size-5" />
        </Button>

        <span className="min-w-0 flex-1 px-2 text-center text-lg font-bold sm:min-w-[10rem]">
          {rangeLabel}
        </span>

        <Button
          size="icon-sm"
          variant="ghost"
          className="size-10"
          disabled={!canNavigate(rangeType)}
          onClick={() => push({ date: shiftAnchor(rangeType, anchor, 1) })}
          aria-label="Next period"
        >
          <ChevronRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}
