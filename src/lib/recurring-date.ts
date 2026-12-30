import { addMonths, addWeeks, addYears, format, getDate, getDaysInMonth, isLastDayOfMonth, parseISO, setDate } from "date-fns";

/** The day of the month a schedule belongs to. `kept` is the day a shorter month moved it away from. */
export const dueDayOf = (dateStr: string, kept?: number | null) => Math.max(kept ?? 0, getDate(parseISO(dateStr)));

/** The next date of a schedule. A payment due on the 31st falls on the last day of a shorter month and then goes back to
 * the 31st, so pass the day it belongs to (`dueDayOf`) when stepping more than once. */
export function advanceRecurringDate(dateStr: string, freq: string, dueDay?: number | null): string {
  const d = parseISO(dateStr);
  if (freq === "weekly") return format(addWeeks(d, 1), "yyyy-MM-dd");
  const next = freq === "yearly" ? addYears(d, 1) : addMonths(d, 1);
  return format(setDate(next, Math.min(dueDayOf(dateStr, dueDay), getDaysInMonth(next))), "yyyy-MM-dd");
}

/** The day to keep next to this date, or null when the date already falls on it. */
export function keptDueDay(dateStr: string, freq: string, dueDay?: number | null): number | null {
  const d = parseISO(dateStr);
  return freq !== "weekly" && dueDay && dueDay > getDate(d) && isLastDayOfMonth(d) ? dueDay : null;
}
