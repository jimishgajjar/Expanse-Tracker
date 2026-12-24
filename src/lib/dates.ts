import {
  startOfDay, startOfWeek, endOfWeek, startOfMonth, startOfYear,
  addDays, addWeeks, addMonths, addYears, format, parseISO,
} from "date-fns";

export type RangeType = "day" | "week" | "month" | "year" | "years" | "all";

export const RANGE_TYPES: RangeType[] = ["day", "week", "month", "year", "years", "all"];
export const RANGE_LABELS: Record<RangeType, string> = {
  day: "Day", week: "Week", month: "Month", year: "Year", years: "Multi-year", all: "All time",
};

// How many years the "Multi-year" view spans, ending at the anchor year.
const YEARS_SPAN = 5;
const WEEK = { weekStartsOn: 1 } as const; // Monday-start weeks
const iso = (d: Date) => format(d, "yyyy-MM-dd");

export const todayISO = () => format(new Date(), "yyyy-MM-dd");

/** Display a stored yyyy-MM-dd day as "24 Nov", adding the year only when it differs from today's. */
export function shortDay(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}/.test(day)) return day ?? "";
  const d = parseISO(day.slice(0, 10));
  return format(d, d.getFullYear() === new Date().getFullYear() ? "d MMM" : "d MMM yyyy");
}

/** Resolve a granularity + anchor date into a [start, end) string range and a label. */
export function getRange(type: RangeType, anchor: string): { start: string; end: string; label: string } {
  const a = parseISO(anchor);
  switch (type) {
    case "day": {
      const s = startOfDay(a);
      return { start: iso(s), end: iso(addDays(s, 1)), label: format(a, "EEE, d MMM yyyy") };
    }
    case "week": {
      const s = startOfWeek(a, WEEK);
      const e = endOfWeek(a, WEEK);
      return { start: iso(s), end: iso(addDays(e, 1)), label: `${format(s, "d MMM")} – ${format(e, "d MMM yyyy")}` };
    }
    case "month": {
      const s = startOfMonth(a);
      return { start: iso(s), end: iso(addMonths(s, 1)), label: format(a, "MMMM yyyy") };
    }
    case "year": {
      const s = startOfYear(a);
      return { start: iso(s), end: iso(addYears(s, 1)), label: format(a, "yyyy") };
    }
    case "years": {
      const endY = startOfYear(a);
      const startY = addYears(endY, -(YEARS_SPAN - 1));
      return { start: iso(startY), end: iso(addYears(endY, 1)), label: `${format(startY, "yyyy")} – ${format(endY, "yyyy")}` };
    }
    case "all":
    default:
      return { start: "0001-01-01", end: "9999-12-31", label: "All time" };
  }
}

/** Move the anchor one period forward (1) or back (-1). No-op for "all". */
export function shiftAnchor(type: RangeType, anchor: string, dir: 1 | -1): string {
  const a = parseISO(anchor);
  switch (type) {
    case "day": return iso(addDays(a, dir));
    case "week": return iso(addWeeks(a, dir));
    case "month": return iso(addMonths(a, dir));
    case "year": return iso(addYears(a, dir));
    case "years": return iso(addYears(a, dir * YEARS_SPAN));
    default: return anchor;
  }
}

export type ComparePeriod = {
  /** The stretch before, [start, end). */
  start: string; end: string;
  /** Where to stop counting the current period, so both sides cover the same days (exclusive). */
  currentEnd: string;
  /** True while the current period is still running. */
  partial: boolean;
  /** What it is compared with, in words: "1–10 Nov", or "November" once the month is over. */
  label: string;
};

/**
 * What a period is fairly compared with. A finished one goes against the whole period before; one
 * still running only against the same days of it, so the 10th isn't set against a full month.
 * Null when there is nothing fair to compare: "all time", or a period that hasn't started.
 */
export function comparePeriod(type: RangeType, anchor: string, today: string): ComparePeriod | null {
  if (type === "all") return null;
  const current = getRange(type, anchor);
  if (current.start > today) return null;
  const before = getRange(type, shiftAnchor(type, anchor, -1));
  const tomorrow = iso(addDays(parseISO(today), 1));
  const partial = tomorrow < current.end;
  // Shorter months stop at their last day: 30 March is set against all of February.
  const end = partial ? iso(addDays(parseISO(shiftAnchor(type, today, -1)), 1)) : before.end;
  return { start: before.start, end, currentEnd: partial ? tomorrow : current.end, partial, label: periodName(type, before.start, end, partial, today) };
}

function periodName(type: RangeType, start: string, end: string, partial: boolean, today: string): string {
  const a = parseISO(start), b = addDays(parseISO(end), -1);
  const year = type === "year" || type === "years" || b.getFullYear() !== parseISO(today).getFullYear() ? " yyyy" : "";
  if (!partial && type === "month") return format(a, `MMMM${year}`);
  if (!partial && type === "year") return format(a, "yyyy");
  if (!partial && type === "years") return `${format(a, "yyyy")}–${format(b, "yyyy")}`;
  if (iso(a) === iso(b)) return format(b, `d MMM${year}`);
  if (start.slice(0, 7) === iso(b).slice(0, 7)) return `${format(a, "d")}–${format(b, `d MMM${year}`)}`;
  return `${format(a, type === "years" ? "d MMM yyyy" : "d MMM")} – ${format(b, `d MMM${year}`)}`;
}

/** "all" and the broad views can't navigate; used to disable prev/next. */
export const canNavigate = (type: RangeType) => type !== "all";
