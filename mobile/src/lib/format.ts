// Exact 2-decimal money, matching the web app's formatter.
const round2 = (n: number) => Math.round(((n || 0) + Number.EPSILON) * 100) / 100;

export function makeMoney(currency: string, locale: string, code?: string | null) {
  // Yen, won and other currencies without cents are written with no decimals.
  let digits = 2;
  try { if (code) digits = Math.min(2, new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2); } catch { /* keep 2 */ }
  let fmt: Intl.NumberFormat;
  try {
    fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  } catch {
    fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  const money = (n: number) => `${currency}${fmt.format(Math.abs(round2(n)))}`;
  return {
    money,
    signed: (n: number) => `${n < 0 ? "−" : "+"}${money(n)}`,
    balance: (n: number) => `${n < 0 ? "−" : ""}${money(n)}`,
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon, 8 Jun" from an ISO yyyy-mm-dd (parsed as local, no timezone shift). */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return `${DOW[dt.getDay()]}, ${d} ${MONTHS[(m || 1) - 1]}`;
}

export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
}
