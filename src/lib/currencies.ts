export type Currency = { code: string; symbol: string; locale: string; label: string };

// Currencies offered in the settings picker. Each maps to a display symbol and
// a locale (the locale controls digit grouping, e.g. ₹ uses lakh grouping).
export const CURRENCIES: Currency[] = [
  { code: "INR", symbol: "₹", locale: "en-IN", label: "Indian Rupee" },
  { code: "USD", symbol: "$", locale: "en-US", label: "US Dollar" },
  { code: "EUR", symbol: "€", locale: "de-DE", label: "Euro" },
  { code: "GBP", symbol: "£", locale: "en-GB", label: "British Pound" },
  { code: "JPY", symbol: "¥", locale: "ja-JP", label: "Japanese Yen" },
  { code: "AUD", symbol: "A$", locale: "en-AU", label: "Australian Dollar" },
  { code: "CAD", symbol: "C$", locale: "en-CA", label: "Canadian Dollar" },
  { code: "SGD", symbol: "S$", locale: "en-SG", label: "Singapore Dollar" },
  { code: "CHF", symbol: "CHF", locale: "de-CH", label: "Swiss Franc" },
  { code: "CNY", symbol: "¥", locale: "zh-CN", label: "Chinese Yuan" },
  { code: "AED", symbol: "AED", locale: "en-AE", label: "UAE Dirham" },
  { code: "ZAR", symbol: "R", locale: "en-ZA", label: "South African Rand" },
  { code: "BRL", symbol: "R$", locale: "pt-BR", label: "Brazilian Real" },
];

export const DEFAULT_CURRENCY_CODE = "INR";

const curated = new Map(CURRENCIES.map((c) => [c.code, c]));
function build(code: string): Currency | null {
  try {
    const symbol = new Intl.NumberFormat("en", { style: "currency", currency: code }).formatToParts(1).find((p) => p.type === "currency")?.value ?? code;
    const label = new Intl.DisplayNames("en", { type: "currency" }).of(code) ?? code;
    return { code, symbol, locale: "en", label };
  } catch { return null; }
}
let all: Currency[] | null = null;
/** Every currency this system knows, the hand-tuned ones first. */
export function allCurrencies(): Currency[] {
  if (all) return all;
  let codes: string[] = [];
  try { codes = Intl.supportedValuesOf("currency"); } catch { /* Older systems: the short list only. */ }
  const rest = codes.filter((c) => !curated.has(c)).map(build).filter((c): c is Currency => !!c && c.label !== c.code)
    .sort((a, b) => a.label.localeCompare(b.label));
  return (all = [...CURRENCIES, ...rest]);
}

export const findCurrencyByCode = (code: string) =>
  curated.get(code) ?? allCurrencies().find((c) => c.code === code);
