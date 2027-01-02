// Reads one bank or card email into a suggested entry. Pure: no network, no database.
// It is deliberately cautious. An email that is not clearly about a card or bank account,
// or that only reminds, advertises or reports a declined charge, yields nothing.
import { REGIONS } from "../regions";
import { inEnglish } from "./languages";

export type Mail = { from: string; subject: string; text: string; receivedOn: string };
export type KnownCard = { id: string; name: string; last4: string | null; bank: string | null; /** Left out for a card. */ type?: string };
export type Kind = "purchase" | "refund" | "payment" | "statement";
export type Reading = {
  kind: Kind;
  /** Null for a statement email that names no balance, and for money in another currency (see `foreign`). */
  amount: number | null;
  /** The amount as the email wrote it, when it is not in the tracker's currency. Never converted. */
  foreign: string | null;
  merchant: string;
  last4: string | null;
  accountId: string | null;
  date: string;
  due: string | null;
  minimum: number | null;
};

const CODES = [...new Set(REGIONS.map((r) => r.currency))];
// A symbol several countries share lists them all: "$" is home money in a Canadian tracker.
const SYMBOLS: [string, string][] = [
  ["CA$", "CAD"], ["C$", "CAD"], ["US$", "USD"], ["AU$", "AUD"], ["A$", "AUD"], ["NZ$", "NZD"], ["S$", "SGD"], ["HK$", "HKD"], ["NT$", "TWD"], ["MX$", "MXN"], ["R$", "BRL"],
  ["$", "CAD USD AUD NZD SGD HKD TWD MXN ARS CLP COP"], ["€", "EUR"], ["£", "GBP"], ["₹", "INR"], ["₨", "INR PKR LKR NPR"], ["Rs", "INR PKR LKR NPR"], ["RS", "INR PKR LKR NPR"], ["rs", "INR PKR LKR NPR"],
  ["¥", "JPY CNY"], ["₩", "KRW"], ["₱", "PHP"], ["฿", "THB"], ["₫", "VND"], ["₪", "ILS"], ["₺", "TRY"], ["₦", "NGN"], ["₴", "UAH"], ["₽", "RUB"], ["৳", "BDT"],
  ["zł", "PLN"], ["Kč", "CZK"], ["kr", "SEK NOK DKK"], ["RM", "MYR"], ["Rp", "IDR"], ["Dhs", "AED"], ["KSh", "KES"],
];
const MEANS = new Map<string, string[]>([...SYMBOLS.map(([k, v]) => [k, v.split(" ")] as [string, string[]]), ...CODES.map((c) => [c, [c]] as [string, string[]])]);
const any = (list: string[]) => list.map((x) => x.replace(/[$]/g, "\\$&")).join("|");
const TOKEN = any([...CODES, ...SYMBOLS.map(([k]) => k)]);
// Written without decimals, so "5000 JPY" is money while "4321 CAD" may be the end of a card number.
const WHOLE = any(["$", "JPY", "KRW", "VND", "CLP", "IDR", "HUF", "€", "£", "zł", "Kč", "kr", "₫"]);
const DIGITS = String.raw`\d{1,3}(?: \d{3})+[.,]\d{2}(?!\d)|\d+(?:[.,'’]\d+)*`;
const END = String.raw`(?!\d|[.,'’]\d|\s?%)`;
// Codes are matched in capitals only: "try 3 times" is not Turkish lira.
const MONEY = new RegExp(
  String.raw`(?<![A-Za-z])(${TOKEN})\.?\s?(${DIGITS})${END}` +
  String.raw`|(?<![\w.,*•#/-])(\d{1,3}(?: \d{3})+[.,]\d{2}|\d+(?:[.,'’]\d+)+)\s?(${TOKEN})(?![A-Za-z]|\s?\d)` +
  String.raw`|(?<![\w.,*•#/-])(\d+)\s?(${WHOLE})(?![A-Za-z]|\s?\d)`, "g");
const THREE_DECIMALS = ["KWD", "BHD", "OMR"];

/** Reads 1,234.56 and 1.234,56 and 1 234,56 and 1'234.50 and 1,23,456 alike. */
function amountOf(raw: string, codes: string[]): number | null {
  const s = raw.replace(/[ '’]/g, "");
  const parts = s.split(/[.,]/), marks = s.replace(/\d/g, "");
  const last = parts[parts.length - 1];
  const mixed = new Set(marks).size > 1;
  // One kind of mark: 1-2 digits after it are decimals, three are thousands (except "KWD 12.500").
  const decimal = marks.length > 0 && (mixed ? marks.indexOf(marks[marks.length - 1]) === marks.length - 1
    : marks.length === 1 && (last.length <= 2 || (last.length === 3 && marks === "." && THREE_DECIMALS.includes(codes[0]))));
  const whole = decimal ? parts.slice(0, -1) : parts;
  if (whole.length > 1 && (whole[whole.length - 1].length !== 3 || whole.slice(1).some((g) => g.length < 2 || g.length > 3))) return null;
  const n = Number(whole.join("") + (decimal ? `.${last}` : ""));
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? Math.round(n * 100) / 100 : null;
}

type Money = { value: number; codes: string[]; text: string };
/** Swaps every amount for a numbered mark, so the wording rules below never deal with number styles. */
function markMoney(s: string, found: Money[]): string {
  return s.replace(MONEY, (all, t1, n1, n2, t2, n3, t3) => {
    const codes = MEANS.get(t1 ?? t2 ?? t3)!;
    const value = amountOf(n1 ?? n2 ?? n3, codes);
    if (value === null) return all;
    found.push({ value, codes, text: all.replace(/\s+/g, " ") });
    return `¤${found.length - 1}¤`;
  });
}
const MARK = "¤(\\d+)¤";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = String.raw`(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?`;
const DATE = String.raw`(\d{4}[-/]\d{2}[-/]\d{2}(?!\d)|${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?[\s-]+${MONTH},?[\s-]+(?:\d{4}|\d{2})(?![\d:])|\d{1,2}([-/.])\d{1,2}\2(?:\d{4}|\d{2})(?!\d))`;

function realDay(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}
function isoDate(raw: string | undefined, near: string): string | null {
  if (!raw) return null;
  const nums = raw.match(/\d+/g)!.map(Number);
  const word = /[A-Za-z]{3,}/.exec(raw.replace(/\d+(st|nd|rd|th)/gi, ""));
  const year = (y: number) => (y < 100 ? 2000 + y : y);
  if (word) return realDay(year(nums[1]), MONTHS.indexOf(word[0].slice(0, 3).toLowerCase()) + 1, nums[0]);
  if (nums[0] > 31) return realDay(nums[0], nums[1], nums[2]);
  // 09/12 is 9 December in most countries and September 12 in some: take the one closest to the email.
  const away = (d: string) => Math.abs(Date.parse(d) - Date.parse(near));
  const options = [realDay(year(nums[2]), nums[1], nums[0]), realDay(year(nums[2]), nums[0], nums[1])].filter((d) => d !== null);
  return options.sort((a, b) => away(a) - away(b))[0] ?? null;
}

// Checked in this order: a statement email often also says "payment", and a refund says "purchase".
const NOT_MONEY = /\b(declined|was not approved|not approved|unsuccessful|pre-?approved|limit increase|one-time (pass)?(code|word)|OTP|verification code|security code|suspicious|fraud alert|upcoming)\b/i;
const STATEMENT = /\b(e-?statement|statement (is |is now |now )?(ready|available)|new statement|statement balance|bill (is |has been )?(generated|ready))\b/i;
const PAYMENT = /\b(payment (of (?:[^.\n]|\.\d){0,30})?(was |has been |is )?(received|posted|processed|applied|credited)|thank you for your payment|(we|we've|we have) received (your|a) payment|payment confirmation|payment received)\b/i;
const REFUND = /\b(refund(ed)?|reversal|reversed|credit (of [^.\n]{0,30})?(was |has been )?(posted|applied|issued))\b/i;
const PURCHASE = /\b(purchase|transaction|charged|charge of|spent|debited|authori[sz]ed|authori[sz]ation|was used|was made|recurring (payment|charge))\b/i;
const ACCOUNT = String.raw`(?:a\/c|acct|account|upi|vpa)\b`;
const MOVED = String.raw`\b(?<!will be |to be )(?:debited|credited|withdrawn|deposited|transferred)\b`;
/** Money moved in or out of a bank account, said in one line. */
const BANK_MOVE = new RegExp(`${MOVED}[^\\n]{0,100}\\b${ACCOUNT}|\\b${ACCOUNT}[^\\n]{0,100}${MOVED}`, "i");
const MONEY_OUT = /\b(debited|withdrawn|withdrawal|sent|paid|transferred)\b/i;
const MONEY_IN = /\b(credited|deposited|received|direct deposit)\b/i;
// Names that say nothing about which bank an account is with.
const PLAIN_NAME = /^(my |main |joint |personal )*(bank|savings?|cash|wallet|chequing|checking|current|salary|main|account)( account| bank)?$/i;
const CARD_WORDS = /\b(credit card|debit card|mastercard|visa|american express|amex|rupay|card ending|card number)\b/i;

/** Who was paid, or who paid, in a bank account email. */
function otherSide(text: string): string {
  const upi = /\b(?:vpa|upi id)\s*:?\s*([\w.-]+@[\w.-]*\w)(?:[ (]+([A-Za-z][A-Za-z .&'-]{2,50}?)(?=\)| on\b|\.|,|\n|$))?/i.exec(text);
  if (upi) return (upi[2] ?? upi[1]).trim();
  return /\b(?:to|from|by)\s+(?!A\/C|Acct|Account|Your|VPA|UPI|NEFT|IMPS|RTGS)([A-Z][\w&'’-]*(?: [A-Z&][\w&'’-]*){0,5})/.exec(text)?.[1].slice(0, 60) ?? "";
}

function merchantOf(text: string): string {
  const label = /(?:^|\n)\s*(?:merchant(?: name)?|where|description|vendor|store)\s*[:\-]\s*([^\n]{2,60})/i.exec(text)?.[1];
  // Some banks write "... ending in 4321. Details: SHOP NAME." in the middle of a sentence.
  const details = /\bdetails\s*:\s*([^\n|]{2,80}?)(?=\.(?:\s|$)|\s*(?:\n|\||$))/i.exec(text)?.[1];
  const inline = /\b(?:at|with)\s+([\p{Lu}\d][\p{L}\w&'’.*#/-]*(?:\s+[\p{Lu}\d&#][\p{L}\w&'’.*#/-]*){0,5})/u.exec(text)?.[1];
  const found = (label ?? details ?? inline ?? "").replace(/\s+(on|for|was|has|using|ending|in the amount)\b.*$/i, "").replace(/[.,;:]+$/, "").trim();
  return found.slice(0, 60);
}

// Interac e-Transfers (Canada) never say "account" until the money is deposited, so they have their own rules.
// Requests, reminders, and transfers that failed or ran out are not money that moved.
const NO_TRANSFER = /\b(request(s|ed|ing)?|remind(er|ing)?|expire[sd]?|expiring|cancel(l?ed|led)?|declined|rejected|failed|unsuccessful|could ?n[o'’]t|(was|were) not|registered|registration|demande|rappel|expiré|annulé|refusé|échoué)(?![\p{L}])/iu;
const SENT_TRANSFER = /\b(accepted|deposited|claimed|received) your\b|\byou(?:['’]ve| have)?(?: successfully)? sent\b|\byour (?:[^.\n]|\.\d){0,40}?transfer(?: of (?:[^.\n]|\.\d){0,20})? to\b|\bvous avez envoyé\b|\ba (?:accepté|déposé) votre\b/iu;
const GOT_TRANSFER = /\b(?:sent you|has sent you|you(?:['’]ve| have)? received|has arrived|ready to be deposited|vous a envoyé|vous avez reçu)(?![\p{L}])/iu;
const PERSON = String.raw`([\p{L}\d][^\n¤<>:;!?]{0,60}?)`;
const SENT_TO = [new RegExp(String.raw`${PERSON} (?:has |a )?(?:accepted|deposited|claimed|received|accepté|déposé) (?:your|votre)\b`, "iu"), new RegExp(String.raw`\b(?:to|à) ${PERSON}(?= (?:for|was|has|is|and|pour|a été)\b|,|\s?$|(?<=\p{L}{2})\.(?:\s|$))`, "iu")];
const GOT_FROM = [new RegExp(String.raw`${PERSON} (?:has )?(?:sent you|vous a envoyé)(?![\p{L}])`, "iu"), new RegExp(String.raw`\b(?:from|de) ${PERSON}(?= (?:and|has|for|et|pour)\b|,|\s?$|(?<=\p{L}{2})\.(?:\s|$))`, "iu")];

/** Undefined when this is not an Interac e-Transfer email, or its wording is not known here. */
function readInterac(mail: Mail, accounts: KnownCard[], home?: string | null): Reading | null | undefined {
  if (!/\binterac\b/i.test(`${mail.from} ${mail.subject}`) || !/transfer|virement/i.test(mail.subject)) return undefined;
  const tidy = (s: string) => s.replace(/\r/g, "").replace(/[ \t\u00a0\u202f]+/g, " ").trim();
  const subject = tidy(mail.subject).replace(/^.*?\b(?:e-?transfer|virement interac)\b\s*(?:®|™)?\s*[:\-–]\s*/i, ""), body = tidy(mail.text).slice(0, 20_000);
  if (NO_TRANSFER.test(subject)) return null;
  // The subject decides. The body also carries the sender's own message and small print, so it only settles a bare subject.
  const line = [subject, body].find((s) => SENT_TRANSFER.test(s) || GOT_TRANSFER.test(s));
  if (!line || (line === body && NO_TRANSFER.test(body.slice(0, 400)))) return undefined;
  const sent = SENT_TRANSFER.test(line);
  const found: Money[] = [];
  const marked = `${markMoney(subject, found)}\n${markMoney(body, found)}`;
  const money = found[0];
  if (!money) return null;
  const isForeign = Boolean(home && !money.codes.includes(home));
  // The wording names the other person. For money received Interac also shows them as the sender, but for money sent that is your own bank.
  const shown = /^"?([^"<]+?)"?\s*</.exec(mail.from)?.[1] ?? "";
  const named = (sent ? SENT_TO : GOT_FROM).flatMap((r) => marked.split("\n").map((l) => r.exec(l)?.[1])).find(Boolean) ?? "";
  const merchant = (named || (!sent && !/interac|notify|no-?reply|\bbank\b|banque/i.test(shown) ? shown : "")).trim().slice(0, 60);
  const text = `${subject}\n${body}`.toLowerCase();
  const banks = accounts.filter((a) => (a.type ?? "card") !== "card" && a.name.length > 2 && !PLAIN_NAME.test(a.name.trim()) && text.includes(a.name.toLowerCase()));
  // The only other date in these emails is when the transfer runs out, so the day it arrived is used.
  return {
    kind: sent ? "purchase" : "refund", amount: isForeign ? null : money.value, foreign: isForeign ? money.text : null, merchant,
    last4: null, accountId: banks.length === 1 ? banks[0].id : null, date: mail.receivedOn, due: null, minimum: null,
  };
}

/** `home` is the tracker's currency code. Without it, every amount is taken as the tracker's own money. */
export function readMail(mail: Mail, accounts: KnownCard[], home?: string | null): Reading | null {
  const transfer = readInterac(mail, accounts, home);
  if (transfer !== undefined) return transfer;
  const translated = inEnglish(`${mail.subject}\u0000${mail.text.slice(0, 20_000).replace(/[\u00a0\u202f]/g, " ")}`)?.split("\u0000");
  return translated ? read({ ...mail, subject: translated[0], text: translated[1] }, accounts, home, `${mail.subject}\n${mail.text}`)
    : read(mail, accounts, home, "");
}

/** `original` is the email before its words were put into English, so a bank's own name is still found. */
function read(mail: Mail, accounts: KnownCard[], home: string | null | undefined, original: string): Reading | null {
  const subject = mail.subject.replace(/\s+/g, " ").trim();
  const body = mail.text.replace(/\r/g, "").replace(/[ \t\u00a0\u202f]+/g, " ").replace(/\n{3,}/g, "\n\n").slice(0, 20_000);
  const all = `${subject}\n${body}`;
  if (NOT_MONEY.test(subject)) return null;

  const cards = accounts.filter((a) => (a.type ?? "card") === "card");
  const banks = accounts.filter((a) => (a.type ?? "card") !== "card");
  const haystack = `${mail.from}\n${all}\n${original}`.toLowerCase();
  const last4 = /(?:ending(?: in| with)?|ending:|card number|account number|\b(?:a\/c|acct)(?: no\.?| number)?|[x*•]{2,})\s*[-:#]?\s*[x*•\s-]*(\d{4})\b/i.exec(all)?.[1] ?? null;
  const byDigits = last4 ? cards.filter((c) => c.last4 === last4) : [];
  const cardBank = cards.filter((c) => c.bank && c.bank.length > 2 && haystack.includes(c.bank.toLowerCase()));
  // Other digits than the card's mean another account at the same bank. Without digits, its bank's email is about the card.
  const fromBank = BANK_MOVE.test(all) && !byDigits.length && !CARD_WORDS.test(all) && (last4 !== null || (!cardBank.length && /\b(bank|banque|banco|banca|caixa|caisse|sparkasse|volksbank)\b|credit union|interac/i.test(haystack)));
  const bankHit = fromBank ? [] : cardBank;
  const matched = byDigits.length === 1 ? byDigits[0] : byDigits.length === 0 && bankHit.length === 1 ? bankHit[0] : null;
  // Other senders' receipts (shops, subscriptions) are not bank emails.
  if (!fromBank && !matched && !byDigits.length && !bankHit.length && !CARD_WORDS.test(all)) return null;

  const found: Money[] = [];
  const markedSubject = markMoney(subject, found);
  const marked = `${markedSubject}\n${markMoney(body, found)}`;
  const pick = (m: RegExpExecArray | null) => (m ? found[Number(m[1])] : null);
  /** The amount that follows a label such as "Minimum payment:", on the same line or the next one. */
  const labelled = (label: string) => pick(new RegExp(`${label}[^\\d¤\\n]{0,40}\\n?\\s{0,3}${MARK}`, "i").exec(marked));
  const dateAfter = (label: string) => isoDate(new RegExp(`${label}[^\\n]{0,25}?(?<!\\d)${DATE}`, "i").exec(all)?.[1], mail.receivedOn);
  const isForeign = (m: Money | null) => Boolean(m && home && !m.codes.includes(home));
  const own = (m: Money | null) => (m && !isForeign(m) ? m.value : null);
  const amounts = (m: Money | null) => ({ amount: own(m), foreign: m && isForeign(m) ? m.text : null });

  if (fromBank) {
    if (STATEMENT.test(subject)) return null;
    const amount = pick(new RegExp(MARK).exec(marked));
    if (!amount) return null;
    // "Debited from your account and credited to a shop" is money out: the first word decides.
    const out = all.search(MONEY_OUT), into = all.search(MONEY_IN);
    const named = banks.filter((b) => (last4 && b.name.includes(last4)) || (b.name.length > 2 && !PLAIN_NAME.test(b.name.trim()) && haystack.includes(b.name.toLowerCase())));
    const exact = last4 ? named.filter((b) => b.name.includes(last4)) : [];
    const account = exact.length === 1 ? exact[0] : named.length === 1 ? named[0] : null;
    const date = dateAfter("(?:^|\\n)\\s*(?:transaction |value |posting )?date\\s*[:\\-]") ?? dateAfter("\\bon") ?? mail.receivedOn;
    return {
      ...amounts(amount), kind: into >= 0 && (out < 0 || into < out) ? "refund" : "purchase", last4, accountId: account?.id ?? null,
      date: date > mail.receivedOn ? mail.receivedOn : date, merchant: otherSide(marked) || merchantOf(marked), due: null, minimum: null,
    };
  }

  const kind: Kind | null = STATEMENT.test(all) ? "statement" : PAYMENT.test(all) ? "payment" : REFUND.test(all) ? "refund" : PURCHASE.test(all) ? "purchase" : null;
  if (!kind) return null;
  // "Your payment is due" is a reminder, not money that moved.
  if (kind !== "statement" && /\bpayment (is |will be )?(due|overdue|past due)\b/i.test(subject)) return null;

  const base = { last4, accountId: matched?.id ?? null, merchant: "", due: null, minimum: null };
  if (kind === "statement") {
    const amount = labelled("(?:new|statement|total|closing|current) balance") ?? labelled("(?<!minimum )amount (?:due|owing)") ?? labelled("total (?:amount )?due");
    return {
      ...base, ...amounts(amount), kind,
      date: dateAfter("statement (?:date|period ending|closing date)") ?? mail.receivedOn,
      due: dateAfter("(?:payment )?due(?: date| on| by)?"),
      minimum: own(labelled("minimum (?:payment|amount)(?: due)?")),
    };
  }
  const first = new RegExp(MARK);
  const amount = pick(first.exec(markedSubject)) ?? labelled("(?:amount|total|purchase|payment|refund|credit|charge) of") ?? labelled("(?:^|\\n)\\s*(?:amount|total)\\s*[:\\-]") ?? pick(first.exec(marked));
  if (!amount) return null;
  const date = dateAfter("(?:^|\\n)\\s*(?:transaction |purchase |payment |posting )?date\\s*[:\\-]") ?? dateAfter("\\bon") ?? mail.receivedOn;
  return { ...base, ...amounts(amount), kind, date: date > mail.receivedOn ? mail.receivedOn : date, merchant: kind === "payment" ? "" : merchantOf(marked) };
}
