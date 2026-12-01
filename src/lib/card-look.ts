export const NETWORKS = { visa: "Visa", mastercard: "Mastercard", amex: "Amex" } as const;
export type Network = keyof typeof NETWORKS;
export type CardFace = { name: string; bank: string | null; network: string | null; holder: string | null; last4: string | null };

// Ground colours only, dark enough for white text. Bank names are set in our own type; no logos.
// More specific names come first: a bank's other brands share words with it.
const BANKS: [name: string, match: RegExp, ground: string][] = [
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
  // Last: other banks issue Amex cards too.
  ["American Express", /\bamex\b|american express/, "#1f5f8b"],
];
export const BANK_NAMES = BANKS.map(([name]) => name);
export const GROUNDS = BANKS.map(([, , ground]) => ground);
const PLAIN = "#0b3d31";

/** What to print on a card. What was entered wins; otherwise the card's name is read. */
export function cardLook(c: CardFace) {
  const find = (text: string) => BANKS.find(([, match]) => match.test(text.toLowerCase()));
  const entered = c.bank?.trim() || null;
  const known = find(entered ?? c.name);
  const text = `${c.name} ${entered ?? ""}`.toLowerCase();
  const network = c.network && Object.hasOwn(NETWORKS, c.network) ? (c.network as Network)
    : /\bvisa\b/.test(text) ? "visa" : /\bmaster ?card\b/.test(text) ? "mastercard" : /\bamex\b|american express/.test(text) ? "amex" : null;
  return { bank: entered ?? known?.[0] ?? null, ground: known?.[2] ?? PLAIN, network: network && NETWORKS[network] };
}
