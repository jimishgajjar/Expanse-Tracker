// The three worldwide networks first, then the ones used mostly in one region.
export const NETWORKS = { visa: "Visa", mastercard: "Mastercard", amex: "Amex", rupay: "RuPay", discover: "Discover", jcb: "JCB", unionpay: "UnionPay", diners: "Diners Club" } as const;
export type Network = keyof typeof NETWORKS;
export type CardFace = { name: string; bank: string | null; network: string | null; holder: string | null; last4: string | null };

type Bank = [name: string, match: RegExp, ground: string];
const AMEX: Bank = ["American Express", /\bamex\b|american express/, "#1f5f8b"];

// Nothing here is a default for everyone: a tracker only gets the banks of its own country,
// taken from its currency. Other countries get no suggestions and type the bank themselves.
// Ground colours only, dark enough for white text. Bank names are set in our own type; no logos.
// More specific names come first (a bank's other brands share words with it), and Amex last,
// because other banks issue Amex cards too.
const BANKS: Record<string, Bank[]> = {
  CA: [
    ["Rogers Bank", /\brogers\b/, "#a51414"],
    ["Tims Financial", /\btims?\b/, "#7d1a26"],
    ["Simplii Financial", /\bsimplii\b/, "#8a2a5b"],
    ["PC Financial", /\bpc\b|president'?s choice/, "#2f3237"],
    ["Canadian Tire Bank", /\btriangle\b|canadian tire/, "#8f1d2c"],
    ["Walmart", /\bwalmart\b/, "#1d4f91"],
    ["Tangerine", /\btangerine\b/, "#b04a08"],
    ["Scotiabank", /\bscotia/, "#b3101d"],
    ["BMO", /\bbmo\b|bank of montreal/, "#0a5c96"],
    ["RBC", /\brbc\b|royal bank/, "#0b3f8c"],
    ["CIBC", /\bcibc\b/, "#74182b"],
    ["TD", /\btd\b|toronto.dominion/, "#0f6b36"],
    ["National Bank", /\bnational bank\b|\bnbc\b/, "#9c1f2b"],
    ["Desjardins", /\bdesjardins\b/, "#00693c"],
    ["Wealthsimple", /\bwealthsimple\b/, "#33302c"],
    ["Neo Financial", /\bneo\b/, "#26323d"],
    ["KOHO", /\bkoho\b/, "#244a5a"],
    ["MBNA", /\bmbna\b/, "#1c4468"],
    ["Capital One", /\bcapital one\b/, "#123f63"],
    ["Brim Financial", /\bbrim\b/, "#3c2f5c"],
    ["Home Trust", /\bhome trust\b/, "#28527a"],
    AMEX,
  ],
  US: [
    ["Chase", /\bchase\b/, "#0b4a8f"],
    ["Bank of America", /bank of america|\bbofa\b/, "#a8102e"],
    ["Wells Fargo", /\bwells fargo\b/, "#a31a1a"],
    ["Citi", /\bciti/, "#0b4f8a"],
    ["Capital One", /\bcapital one\b/, "#123f63"],
    ["Discover", /\bdiscover\b/, "#a8480a"],
    ["U.S. Bank", /\bu\.?s\.? bank\b/, "#0c2074"],
    ["Apple Card", /\bapple\b/, "#2f3237"],
    ["Synchrony", /\bsynchrony\b/, "#3b3d40"],
    ["Barclays", /\bbarclay/, "#00609c"],
    ["PNC", /\bpnc\b/, "#9a4a08"],
    ["TD Bank", /\btd\b/, "#0f6b36"],
    ["Navy Federal", /\bnavy federal\b/, "#0c2a5c"],
    ["USAA", /\busaa\b/, "#12305a"],
    AMEX,
  ],
  IN: [
    ["HDFC Bank", /\bhdfc\b/, "#0b3f8c"],
    ["ICICI Bank", /\bicici\b/, "#9c3a12"],
    ["SBI Card", /\bsbi\b|state bank/, "#1a4f9c"],
    ["Axis Bank", /\baxis\b/, "#86153f"],
    ["Kotak Mahindra Bank", /\bkotak\b/, "#b3101d"],
    ["IndusInd Bank", /\bindusind\b/, "#7a2318"],
    ["IDFC FIRST Bank", /\bidfc\b/, "#8c1c24"],
    ["Yes Bank", /\byes bank\b/, "#0b4f8a"],
    ["RBL Bank", /\brbl\b/, "#1c3f7a"],
    ["Bank of Baroda", /\bbaroda\b|\bbob\b/, "#a8480a"],
    ["Federal Bank", /\bfederal bank\b/, "#0d3b7a"],
    ["AU Small Finance Bank", /\bau (small|bank)\b/, "#5c2a7a"],
    ["HSBC", /\bhsbc\b/, "#a81010"],
    ["Standard Chartered", /\bstandard chartered\b|\bstanchart\b/, "#0a6b4a"],
    AMEX,
  ],
  GB: [
    ["Barclaycard", /\bbarclay/, "#00609c"],
    ["HSBC", /\bhsbc\b/, "#a81010"],
    ["Lloyds Bank", /\blloyds\b/, "#0a5a3c"],
    ["NatWest", /\bnatwest\b/, "#42145f"],
    ["Santander", /\bsantander\b/, "#b3101d"],
    ["Nationwide", /\bnationwide\b/, "#0c2a5c"],
    ["Halifax", /\bhalifax\b/, "#0b4a8f"],
    ["Monzo", /\bmonzo\b/, "#b3392e"],
    ["Tesco Bank", /\btesco\b/, "#0b4f8a"],
    ["Virgin Money", /\bvirgin\b/, "#a1121c"],
    ["MBNA", /\bmbna\b/, "#1c4468"],
    ["Capital One", /\bcapital one\b/, "#123f63"],
    AMEX,
  ],
  AU: [
    ["Commonwealth Bank", /\bcommbank\b|\bcommonwealth\b|\bcba\b/, "#2f3237"],
    ["Westpac", /\bwestpac\b/, "#a81010"],
    ["ANZ", /\banz\b/, "#0b4f8a"],
    ["NAB", /\bnab\b/, "#8c1c1c"],
    ["Macquarie", /\bmacquarie\b/, "#33302c"],
    ["Bendigo Bank", /\bbendigo\b/, "#86153f"],
    ["ING", /\bing\b/, "#b04a08"],
    AMEX,
  ],
};

// Currencies used by one country. The euro is shared, so it names no country.
const COUNTRY_OF: Record<string, string> = {
  CAD: "CA", USD: "US", INR: "IN", GBP: "GB", AUD: "AU", JPY: "JP", SGD: "SG", CHF: "CH", CNY: "CN", AED: "AE", ZAR: "ZA", BRL: "BR",
};
/** The tracker's country, from its currency. Null when the currency doesn't name one. */
/** Only a fallback for trackers that have not chosen a country in Settings. */
export const countryOfCurrency = (code: string | null | undefined): string | null => (code && COUNTRY_OF[code]) || null;

export const COUNTRIES = Object.keys(BANKS);
export const bankNames = (country: string | null | undefined) => (BANKS[country ?? ""] ?? []).map(([name]) => name);
export const bankGrounds = (country: string) => (BANKS[country] ?? []).map(([, , ground]) => ground);
/** A card name to show as an example, from the tracker's own country when it is known. */
export const cardExample = (country: string | null | undefined) => `For example, ${BANKS[country ?? ""]?.[0][0] ?? "Everyday"} Visa`;

const PLAIN = "#0b3d31";
// For banks we don't know: a steady colour from the name, so two cards don't look the same.
export const PALETTE = [PLAIN, "#123f63", "#74182b", "#3c2f5c", "#2f3237", "#0f6b36", "#8a2a5b", "#28527a", "#7a2318"];
const OTHER_NETWORKS: [RegExp, string][] = [[/\brupay\b/, "RuPay"], [/\bdiscover\b/, "Discover"], [/\bjcb\b/, "JCB"], [/\bunionpay\b/, "UnionPay"], [/\bdiners\b/, "Diners Club"]];

/** What to print on a card. What was entered wins; otherwise the card's name is read. */
export function cardLook(c: CardFace, country?: string | null) {
  const banks = BANKS[country ?? ""] ?? [];
  const entered = c.bank?.trim() || null;
  const known = banks.find(([, match]) => match.test((entered ?? c.name).toLowerCase()));
  const text = `${c.name} ${entered ?? ""}`.toLowerCase();
  const network = c.network && Object.hasOwn(NETWORKS, c.network) ? NETWORKS[c.network as Network]
    : /\bvisa\b/.test(text) ? NETWORKS.visa : /\bmaster ?card\b/.test(text) ? NETWORKS.mastercard : /\bamex\b|american express/.test(text) ? NETWORKS.amex
    : OTHER_NETWORKS.find(([match]) => match.test(text))?.[1] ?? null;
  const key = (entered ?? c.name).trim().toLowerCase();
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return { bank: entered ?? known?.[0] ?? null, ground: known?.[2] ?? (key ? PALETTE[hash % PALETTE.length] : PLAIN), network };
}
