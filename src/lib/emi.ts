import { advanceRecurringDate, dueDayOf } from "./recurring-date";

/** The parts of a schedule an instalment plan is worked out from. */
export type EmiInput = {
  amount: number; frequency: string; nextDate: string; dueDay?: number | null;
  /** How many payments there are in all, and how many are already made. */
  maxOccurrences: number | null; occurrenceCount: number;
  totalAmount?: number | null;
  /** The amount financed and its yearly interest in percent, when known. */
  principal?: number | null; interestRate?: number | null;
};

export type EmiPlan = {
  count: number; paid: number; left: number; percent: number;
  paidAmount: number; leftAmount: number; total: number;
  /** The date of the last payment, or null when everything is paid. */
  lastDate: string | null;
  principal: number | null;
  /** All the interest over the plan, and the part still to come. Null without the amount financed. */
  interest: number | null; interestLeft: number | null;
  /** Yearly interest the payments really work out to. */
  rate: number | null;
};

const round = (n: number) => Math.round(n * 100) / 100;
const perYear = (frequency: string) => (frequency === "weekly" ? 52 : frequency === "biweekly" ? 26 : frequency === "yearly" ? 1 : 12);

/** The equal payment that clears a loan with interest on what is still owed, the way banks work out an EMI. */
export function emiPayment(principal: number, yearlyRate: number, count: number, frequency: string): number | null {
  if (!(principal > 0) || !(yearlyRate >= 0) || !Number.isInteger(count) || count < 1) return null;
  const i = yearlyRate / 100 / perYear(frequency);
  const payment = i === 0 ? principal / count : (principal * i) / (1 - (1 + i) ** -count);
  return Number.isFinite(payment) ? round(payment) : null;
}

/** The interest for each period that makes these payments clear the loan. Payments decide it, so fees show up too. */
function periodRate(principal: number, payment: number, count: number): number {
  let low = 0, high = 1;
  const worth = (i: number) => (payment * (1 - (1 + i) ** -count)) / i;
  while (worth(high) > principal && high < 1e6) high *= 2;
  for (let k = 0; k < 100; k++) {
    const mid = (low + high) / 2;
    if (worth(mid) > principal) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

/** How far an instalment plan is, or null until the number of payments is known. */
export function emiPlan(r: EmiInput): EmiPlan | null {
  const count = r.maxOccurrences;
  if (!count || count < 1 || !(r.amount > 0)) return null;
  const paid = Math.min(count, Math.max(0, r.occurrenceCount)), left = count - paid;
  const sum = round(count * r.amount);
  // Without interest the last payment takes up the cents lost to rounding, so the total is the price itself.
  const even = r.principal && !r.interestRate && Math.abs(sum - r.principal) <= count * 0.01;
  const total = r.totalAmount ?? (even ? r.principal! : sum);
  const paidAmount = left === 0 ? total : Math.min(total, round(paid * r.amount));
  const leftAmount = round(total - paidAmount);
  let lastDate = left ? r.nextDate : null;
  const dueDay = dueDayOf(r.nextDate, r.dueDay);
  // A plan of thousands of payments is a typing mistake; don't walk through it.
  for (let k = 1; lastDate && k < Math.min(left, 2000); k++) lastDate = advanceRecurringDate(lastDate, r.frequency, dueDay);

  const principal = r.principal ?? null;
  let interest: number | null = null, interestLeft: number | null = null, rate: number | null = null;
  if (principal) {
    // Payments are rounded to the cent, so a cent on each one is not interest.
    const extra = round(total - principal), real = extra > count * 0.01 ? extra : 0;
    interest = real; interestLeft = 0; rate = 0;
    if (real) {
      const each = total / count, i = periodRate(principal, each, count);
      const owed = left ? (each * (1 - (1 + i) ** -left)) / i : 0;
      interestLeft = Math.max(0, Math.min(real, round(leftAmount - owed)));
      rate = Math.round(i * perYear(r.frequency) * 10000) / 100;
    }
  }
  return { count, paid, left, percent: Math.floor((paid / count) * 100), paidAmount, leftAmount, total, lastDate, principal, interest, interestLeft, rate };
}

/** The name with numbering taken out: "Phone instalment 4 (Sam)" and "Phone instalment (Sam)" are the same plan. */
export const planName = (note: string) => note.toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
