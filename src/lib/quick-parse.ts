import { addDays, format, parseISO, subDays } from "date-fns";

export type ParseRef = { id: string; name: string; card?: boolean };
export type ParsedEntry = {
  type?: "income" | "expense";
  amount?: string;
  date?: string;
  accountId?: string;
  categoryId?: string;
  note: string;
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const INCOME_WORDS = /^(income|got|received|salary|pay|paid me|refund|cashback|bonus)$/i;
const PAID_WITH = /^(on|with|using|via)$/i;
const FILLER = /^(on|at|for|from|to|in|the|a|an|spent|paid|bought|via|with|using)$/i;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Longest category or account name found in the words, so "eating out" beats "eating". */
function findName(words: string[], refs: ParseRef[]): { ref: ParseRef; at: number; len: number } | null {
  let best: { ref: ParseRef; at: number; len: number } | null = null;
  // Card names are often shop names too ("Tims", "Rogers"), so a single word only means the
  // card after "on", "with", "using" or "via", and only when exactly one card fits.
  const first = (r: ParseRef) => norm(r.name).split(" ")[0];
  const pays = (i: number) => i > 0 && PAID_WITH.test(words[i - 1]);
  for (const ref of refs) {
    const target = norm(ref.name).split(" ").filter(Boolean);
    if (!target.length) continue;
    const same = (w: string, t: string) => w === t || w + "s" === t || w.replace(/y$/, "ies") === t || w === t + "s";
    for (let i = 0; i < words.length; i++) {
      const fits = i + target.length <= words.length;
      const single = !!ref.card && target.length === 1;
      const hit = (!single || pays(i)) && fits && words.slice(i, i + target.length).every((w, j) => same(norm(w), target[j]));
      // A distinctive first word of a longer name also counts: "Robin" finds "Robin Saving Account".
      const lead = !hit && same(norm(words[i]), target[0]) && (ref.card
        ? pays(i) && refs.filter((r) => r.card && first(r) === target[0]).length === 1
        : target.length > 1 && target[0].length >= 4);
      const len = hit ? target.length : 1;
      if ((hit || lead) && (!best || len > best.len)) best = { ref, at: i, len };
    }
  }
  return best;
}

/**
 * Turn "40 Costco groceries yesterday" or "+2600 salary Alex nov 28" into form values.
 * Only fills what it finds; the person still checks the form and presses Save.
 */
export function parseQuickEntry(text: string, opts: { today: string; categories: ParseRef[]; accounts: ParseRef[] }): ParsedEntry {
  let words = text.trim().split(/\s+/).filter(Boolean);
  const out: ParsedEntry = { note: "" };
  const today = parseISO(opts.today);

  // Dates: today, yesterday, a weekday (the most recent one), or "nov 3" / "3 nov".
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase();
    let date: Date | null = null, used = 1;
    if (w === "today") date = today;
    else if (w === "yesterday") date = subDays(today, 1);
    else if (WEEKDAYS.includes(w)) {
      const back = (today.getDay() - WEEKDAYS.indexOf(w) + 7) % 7 || 7;
      date = subDays(today, back);
    } else {
      const next = words[i + 1]?.toLowerCase() ?? "";
      const m1 = MONTHS.indexOf(w.slice(0, 3)), d1 = Number(next);
      const m2 = MONTHS.indexOf(next.slice(0, 3)), d2 = Number(w);
      if (m1 >= 0 && /^[a-z]+$/.test(w) && d1 >= 1 && d1 <= 31) { date = new Date(today.getFullYear(), m1, d1); used = 2; }
      else if (m2 >= 0 && /^[a-z]+$/.test(next) && d2 >= 1 && d2 <= 31) { date = new Date(today.getFullYear(), m2, d2); used = 2; }
      // A date later this year without a year almost always means last year.
      if (date && date > addDays(today, 1)) date = new Date(date.getFullYear() - 1, date.getMonth(), date.getDate());
    }
    if (date) {
      out.date = format(date, "yyyy-MM-dd");
      words.splice(i, used);
      break;
    }
  }

  // Amount: the first number, allowing $, commas and a leading +.
  const amountAt = words.findIndex((w) => /^[+-]?[$₹€£]?\d[\d,]*(\.\d{1,2})?$/.test(w));
  if (amountAt >= 0) {
    const raw = words[amountAt];
    if (raw.startsWith("+")) out.type = "income";
    out.amount = String(Number(raw.replace(/[^\d.]/g, "")));
    words.splice(amountAt, 1);
  }

  // Income words switch the type and leave the note.
  const incomeAt = words.findIndex((w) => INCOME_WORDS.test(w));
  if (incomeAt >= 0) out.type = "income";

  const account = findName(words, opts.accounts);
  if (account) {
    out.accountId = account.ref.id;
    const joined = account.ref.card && account.at > 0 && PAID_WITH.test(words[account.at - 1]) ? 1 : 0;
    words.splice(account.at - joined, account.len + joined);
  }
  const category = findName(words, opts.categories);
  if (category) out.categoryId = category.ref.id;

  words = words.filter((w, i) => !(FILLER.test(w) && (i === 0 || i === words.length - 1)));
  const note = words.join(" ").trim();
  out.note = note ? note.charAt(0).toUpperCase() + note.slice(1) : "";
  out.type ??= "expense";
  return out;
}
