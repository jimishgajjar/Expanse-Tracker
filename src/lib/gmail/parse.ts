// Reads one bank or card email into a suggested entry. Pure: no network, no database.
// It is deliberately cautious. An email that is not clearly about one of the member's cards,
// or that only reminds, advertises or reports a declined charge, yields nothing.

export type Mail = { from: string; subject: string; text: string; receivedOn: string };
export type KnownCard = { id: string; name: string; last4: string | null; bank: string | null };
export type Kind = "purchase" | "refund" | "payment" | "statement";
export type Reading = {
  kind: Kind;
  /** Null only for a statement email that names no balance. */
  amount: number | null;
  merchant: string;
  last4: string | null;
  accountId: string | null;
  date: string;
  due: string | null;
  minimum: number | null;
};

const MONEY = String.raw`(?:CA\$|C\$|US\$|CAD|USD|INR|Rs\.?|₹|\$|€|£)\s?(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d,]*\d?%)`;
const MONEY_AFTER = String.raw`(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s?(?:CAD|USD|INR)\b`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = String.raw`(\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?,?\s+\d{4})`;

const number = (raw: string | undefined) => {
  if (!raw) return null;
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? Math.round(n * 100) / 100 : null;
};
const firstMoney = (s: string) => number(new RegExp(MONEY, "i").exec(s)?.[1] ?? new RegExp(MONEY_AFTER, "i").exec(s)?.[1]);
/** The amount that follows a label such as "Minimum payment:", on the same line or the next one. */
const labelled = (s: string, label: string) => number(new RegExp(`${label}[^\\d$₹€£\\n]{0,40}\\n?\\s{0,3}${MONEY}`, "i").exec(s)?.[1]);

function isoDate(raw: string | undefined): string | null {
  if (!raw) return null;
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else {
    const word = /([A-Za-z]{3})/.exec(raw);
    const nums = raw.match(/\d+/g);
    if (!word || !nums || nums.length < 2) return null;
    m = MONTHS.indexOf(word[1].toLowerCase()) + 1;
    [d, y] = [Number(nums[0]), Number(nums[1])];
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!m || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}
const dateAfter = (s: string, label: string) => isoDate(new RegExp(`${label}[^\\n]{0,25}?${DATE}`, "i").exec(s)?.[1]);

// Checked in this order: a statement email often also says "payment", and a refund says "purchase".
const NOT_MONEY = /\b(declined|was not approved|not approved|unsuccessful|pre-?approved|limit increase|one-time (pass)?code|verification code|security code|suspicious|fraud alert|upcoming)\b/i;
const STATEMENT = /\b(e-?statement|statement (is |is now |now )?(ready|available)|new statement|statement balance|bill (is |has been )?(generated|ready))\b/i;
const PAYMENT = /\b(payment (of [^.\n]{0,30})?(was |has been |is )?(received|posted|processed|applied|credited)|thank you for your payment|(we|we've|we have) received (your|a) payment|payment confirmation|payment received)\b/i;
const REFUND = /\b(refund(ed)?|reversal|reversed|credit (of [^.\n]{0,30})?(was |has been )?(posted|applied|issued))\b/i;
const PURCHASE = /\b(purchase|transaction|charged|charge of|spent|debited|authori[sz]ed|authori[sz]ation|was used|was made|recurring (payment|charge))\b/i;
const CARD_WORDS = /\b(credit card|debit card|mastercard|visa|american express|amex|rupay|card ending|card number)\b/i;

function merchantOf(text: string): string {
  const label = /(?:^|\n)\s*(?:merchant(?: name)?|where|description|vendor|store)\s*[:\-]\s*([^\n]{2,60})/i.exec(text)?.[1];
  // Some banks write "... ending in 4321. Details: SHOP NAME." in the middle of a sentence.
  const details = /\bdetails\s*:\s*([^\n|]{2,80}?)(?=\.(?:\s|$)|\s*(?:\n|\||$))/i.exec(text)?.[1];
  const inline = /\b(?:at|with)\s+([A-Z0-9][\w&'’.*#/-]*(?:\s+[A-Z0-9&#][\w&'’.*#/-]*){0,5})/.exec(text)?.[1];
  const found = (label ?? details ?? inline ?? "").replace(/\s+(on|for|was|has|using|ending|in the amount)\b.*$/i, "").replace(/[.,;:]+$/, "").trim();
  return found.slice(0, 60);
}

export function readMail(mail: Mail, cards: KnownCard[]): Reading | null {
  const subject = mail.subject.replace(/\s+/g, " ").trim();
  const body = mail.text.replace(/\r/g, "").replace(/[ \t ]+/g, " ").replace(/\n{3,}/g, "\n\n").slice(0, 20_000);
  const all = `${subject}\n${body}`;
  if (NOT_MONEY.test(subject)) return null;

  const last4 = /(?:ending(?: in| with)?|ending:|card number|account number|[x*•]{2,})\s*[-:#]?\s*[x*•\s-]*(\d{4})\b/i.exec(all)?.[1] ?? null;
  const byDigits = last4 ? cards.filter((c) => c.last4 === last4) : [];
  const bankHit = cards.filter((c) => c.bank && c.bank.length > 2 && `${mail.from}\n${all}`.toLowerCase().includes(c.bank.toLowerCase()));
  const matched = byDigits.length === 1 ? byDigits[0] : byDigits.length === 0 && bankHit.length === 1 ? bankHit[0] : null;
  // Other senders' receipts (shops, subscriptions) are not card emails.
  if (!matched && !byDigits.length && !bankHit.length && !CARD_WORDS.test(all)) return null;

  const kind: Kind | null = STATEMENT.test(all) ? "statement" : PAYMENT.test(all) ? "payment" : REFUND.test(all) ? "refund" : PURCHASE.test(all) ? "purchase" : null;
  if (!kind) return null;
  // "Your payment is due" is a reminder, not money that moved.
  if (kind !== "statement" && /\bpayment (is |will be )?(due|overdue|past due)\b/i.test(subject)) return null;

  const base = { last4, accountId: matched?.id ?? null, merchant: "", due: null, minimum: null };
  if (kind === "statement") {
    const amount = labelled(all, "(?:new|statement|total|closing|current) balance") ?? labelled(all, "(?<!minimum )amount (?:due|owing)") ?? labelled(all, "total (?:amount )?due");
    return {
      ...base, kind, amount,
      date: dateAfter(all, "statement (?:date|period ending|closing date)") ?? mail.receivedOn,
      due: dateAfter(all, "(?:payment )?due(?: date| on| by)?"),
      minimum: labelled(all, "minimum (?:payment|amount)(?: due)?"),
    };
  }
  const amount = firstMoney(subject) ?? labelled(all, "(?:amount|total|purchase|payment|refund|credit|charge) of") ?? labelled(all, "(?:^|\\n)\\s*(?:amount|total)\\s*[:\\-]") ?? firstMoney(body);
  if (amount === null) return null;
  const date = dateAfter(all, "(?:^|\\n)\\s*(?:transaction |purchase |payment |posting )?date\\s*[:\\-]") ?? dateAfter(all, "\\bon") ?? mail.receivedOn;
  return { ...base, kind, amount, date: date > mail.receivedOn ? mail.receivedOn : date, merchant: kind === "payment" ? "" : merchantOf(all) };
}
