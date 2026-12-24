import type { MoneyDate } from "./money-date";

/**
 * The month in plain words. `facts` is what may be sent to Claude (totals and category names
 * only); `text` is the letter used when Claude is not configured or not reachable.
 */
export function draftLetter(d: MoneyDate, money: (n: number) => string = (n) => n.toFixed(2)): { facts: string; text: string } {
  const monthName = new Date(`${d.month}-01T00:00:00Z`).toLocaleDateString("en", { month: "long", timeZone: "UTC" });
  const kept = d.income - d.expense;
  const pct = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);
  const spendChange = pct(d.soFar?.expense ?? d.expense, d.prevExpense);
  // A month still running is only set against the same days of the one before.
  const before = d.soFar ? `the same days last month (${d.soFar.label})` : "last month";
  const rate = d.income > 0 ? Math.round((kept / d.income) * 100) : null;

  const facts = [
    `Month: ${monthName}.`,
    `Spent ${money(d.expense)} (${before} ${money(d.prevExpense)}). Came in ${money(d.income)} (${before} ${money(d.prevIncome)}). Kept ${money(kept)}${rate !== null ? `, ${rate}% of income` : ""}.`,
    d.movers.length ? `Biggest category changes${d.soFar ? `, ${d.soFar.label} against this month so far` : ""}: ${d.movers.map((m) => `${m.name} ${money(m.before)} to ${money(m.now)}`).join("; ")}.` : "No category changes to report.",
    d.overBudget.length ? `Over budget: ${d.overBudget.map((b) => `${b.name} ${money(b.spent)} of ${money(b.budget)}`).join("; ")}.` : "No budget was exceeded.",
    d.uncategorised ? `${d.uncategorised} entries have no category yet.` : "",
    d.lastAgreed.length ? `Last month they agreed: ${d.lastAgreed.join("; ")}.` : "",
  ].filter(Boolean).join("\n");

  const lines: string[] = [];
  if (!d.income && !d.expense) {
    lines.push(`Nothing has been recorded for ${monthName} yet. Add this month's entries and the letter will fill in.`);
    return { facts, text: lines.join("\n\n") };
  }
  lines.push(
    `In ${monthName} you spent ${money(d.expense)}${spendChange === null ? "" : spendChange === 0 ? `, the same as ${before}` : `, ${Math.abs(spendChange)}% ${spendChange > 0 ? "more" : "less"} than ${before}`}, and ${money(d.income)} came in. ` +
    (kept >= 0 ? `You kept ${money(kept)}${rate !== null ? ` (${rate}% of what came in)` : ""}.` : `You spent ${money(-kept)} more than came in.`),
  );
  const up = d.movers.filter((m) => m.now > m.before).sort((a, b) => (b.now - b.before) - (a.now - a.before))[0];
  const down = d.movers.filter((m) => m.now < m.before).sort((a, b) => (a.now - a.before) - (b.now - b.before))[0];
  const moved: string[] = [];
  if (up) moved.push(`${up.name} rose the most, from ${money(up.before)} to ${money(up.now)}`);
  if (down) moved.push(`${down.name} fell the most, from ${money(down.before)} to ${money(down.now)}`);
  if (moved.length) lines.push(`${moved.join(", while ")}.`);
  const over = d.overBudget[0];
  lines.push(
    over
      ? `One thing to try next month: ${over.name} went over its ${money(over.budget)} budget by ${money(over.spent - over.budget)}. Decide together whether the budget or the spending should change.`
      : up
        ? `One thing to try next month: keep an eye on ${up.name}. If the rise was a one-off, note it; if not, consider a budget for it.`
        : "One thing to try next month: pick one category you'd both like to spend less on and set a budget for it.",
  );
  return { facts, text: lines.join("\n\n") };
}
