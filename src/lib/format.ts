// Currency + number formatting. The active currency/locale come from app
// settings (DB) at runtime via the SettingsProvider; these env values are only
// the initial defaults.
export const DEFAULT_CURRENCY = process.env.NEXT_PUBLIC_CURRENCY ?? "₹";
export const DEFAULT_LOCALE = process.env.NEXT_PUBLIC_LOCALE ?? "en-IN";

export type Formatters = {
  money: (n: number, opts?: { decimals?: boolean }) => string;
  signedMoney: (n: number) => string;
  balanceMoney: (n: number) => string;
  /** A short amount for chart axes: no decimals, and 12K or 1.2L style once it is large. */
  axisMoney: (n: number) => string;
};

// Round to exactly 2 decimals (cents) so summed floats can't drift the value
// that gets displayed — e.g. 1740.9999999998 → 1741.00.
const round2 = (n: number) => Math.round(((n || 0) + Number.EPSILON) * 100) / 100;

/** How many decimals a currency is written with: 0 for yen or won, otherwise 2 (amounts are stored to 2). */
export function currencyDecimals(code?: string | null): number {
  if (!code) return 2;
  try { return Math.min(2, new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2); } catch { return 2; }
}

export function makeFormatters(currency: string, locale: string, code?: string | null): Formatters {
  // Two decimals, matching the precision amounts are entered with, unless the currency has none.
  const digits = currencyDecimals(code);
  const fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const money = (n: number) => `${currency}${fmt.format(Math.abs(round2(n)))}`;
  const signedMoney = (n: number) => `${n < 0 ? "−" : "+"}${money(n)}`;
  const balanceMoney = (n: number) => `${n < 0 ? "−" : ""}${money(n)}`;
  const short = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const axisMoney = (n: number) => `${n < 0 ? "−" : ""}${currency}${(Math.abs(n) >= 10_000 ? short : whole).format(Math.abs(n))}`;
  return { money, signedMoney, balanceMoney, axisMoney };
}

// Defaults for server-side / non-React contexts (e.g. the Excel export route).
const def = makeFormatters(DEFAULT_CURRENCY, DEFAULT_LOCALE);
export const money = def.money;
export const signedMoney = def.signedMoney;
export const balanceMoney = def.balanceMoney;
