import { CARD_BILL_PATTERN } from "./card-bill";

export type CardRow = {
  id: string; name: string; icon: string; color: string;
  /** What is owed today; negative means the card is in credit. */
  owed: number;
  bank: string | null; network: string | null; holder: string | null;
  last4: string | null; limit: number | null; statementDay: number | null; dueDay: number | null;
  openedOn: string | null; statementDate: string | null; statementAmount: number | null;
  /** The due date typed in from the bill, for the statement above. */
  statementDue: string | null;
  /** The minimum payment typed in from the bill, the yearly interest rate and the cashback rate, each optional. */
  statementMinimum: number | null; apr: number | null; cashbackRate: number | null;
  /** Owed at the end of the last statement date, and payments or refunds since. Null without a statement day. */
  owedAtClose: number | null; creditsSince: number | null;
};

const iso = (y: number, m: number, d: number) => {
  // Short months close on their last day.
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
};
const parts = (day: string) => [Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1] as const;

/** The most recent statement date on or before today. */
export function lastClose(today: string, statementDay: number): string {
  const [y, m] = parts(today);
  const here = iso(y, m, statementDay);
  return here <= today ? here : iso(y, m - 1, statementDay);
}
/** The first due day after a statement date. */
export function dueAfter(close: string, dueDay: number): string {
  const [y, m] = parts(close);
  const here = iso(y, m, dueDay);
  return here > close ? here : iso(y, m + 1, dueDay);
}
const round = (n: number) => Math.round(n * 100) / 100;

export function cardStatus(c: CardRow, today: string) {
  const close = c.statementDay ? lastClose(today, c.statementDay) : null;
  const entered = close !== null && c.statementDate === close && c.statementAmount !== null;
  // The date on the bill wins over the usual due day.
  const due = entered && c.statementDue ? c.statementDue : close && c.dueDay ? dueAfter(close, c.dueDay) : null;
  // Before the card was added here there is no history to work a statement out from.
  const known = close !== null && c.owedAtClose !== null && !!c.openedOn && c.openedOn <= close;
  const statement = entered ? c.statementAmount! : known ? c.owedAtClose! : null;
  // Payments made before the card was added are already in its opening balance.
  const counted = entered && !known && c.openedOn ? Math.min(Math.max(0, c.owed), Math.max(0, statement! - (c.creditsSince ?? 0))) : null;
  const remaining = statement === null ? null : round(counted ?? Math.max(0, statement - (c.creditsSince ?? 0)));
  return {
    close, due, entered, statement, remaining,
    /** Statement amount minus what is recorded: positive means purchases are missing here. */
    difference: entered && known ? round(c.statementAmount! - c.owedAtClose!) : null,
    available: c.limit === null ? null : round(c.limit - c.owed),
    used: c.limit === null ? null : Math.max(0, Math.round((c.owed / c.limit) * 100)),
    overdue: !!due && due < today && (remaining ?? 0) > 0,
    /** The least the bank will accept this month, while something is still due. */
    minimum: entered && c.statementMinimum !== null && (remaining ?? 0) > 0 ? round(Math.min(c.statementMinimum, remaining!)) : null,
    /** About one month of interest if what is left is not paid by the due date. An estimate: banks work it out daily. */
    interest: c.apr && (remaining ?? 0) > 0 ? round((remaining! * c.apr) / 100 / 12) : null,
    /** About what the purchases since the last statement earn back. */
    cashback: c.cashbackRate && c.owedAtClose !== null ? round((Math.max(0, c.owed - c.owedAtClose + (c.creditsSince ?? 0)) * c.cashbackRate) / 100) : null,
  };
}

/** An expense that looks like paying a card bill, which would count the purchases twice. */
export function looksLikeCardPayment(note: string, category: string, cards: { name: string }[]): boolean {
  if (CARD_BILL_PATTERN.test(category) || CARD_BILL_PATTERN.test(note)) return true;
  const words = note.toLowerCase();
  return /\b(payment|paid off)\b/.test(words) && cards.some((c) => words.includes(c.name.toLowerCase().split(/\s+/)[0]));
}
