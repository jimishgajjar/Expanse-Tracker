// Chart colours. Every value here was checked with the data-viz palette validator against the
// card surface in both themes: neighbours stay apart for colour-blind readers (worst pair 9.2
// light, 9.4 dark, target 8) and for everyone else (27.6 / 19.7, floor 15). The hex values live
// in globals.css as --series-1..6, --series-other, --flow-in and --flow-out.
// Dark mode sits on #17212c since the "Clear signs" redesign: every colour there is at least 3:1.
// Three light-mode colours sit under 3:1 on white, so a chart using them always has a legend
// and the same figures in a list beside it.
export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)", "var(--series-6)"] as const;
export const SERIES_OTHER = "var(--series-other)";

/**
 * A colour for each named series. The colour follows the name, not the rank: the first six
 * names are put in alphabetical order before colours are handed out, so two categories swapping
 * places in the ranking keep their colours. Anything past six shares the neutral "other" colour;
 * a seventh hue would not be told apart reliably.
 */
export function seriesColors(names: string[]): Map<string, string> {
  const shown = names.slice(0, SERIES.length);
  const order = [...shown].sort((a, b) => a.localeCompare(b));
  return new Map(names.map((n) => [n, shown.includes(n) ? SERIES[order.indexOf(n)] : SERIES_OTHER]));
}
