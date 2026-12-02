import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import { claimCardReminders, createCard, listCards, payCard, saveStatement, updateCard } from "../card-store";
import { cardStatus, dueAfter, lastClose, looksLikeCardPayment } from "../cards";
import { bankGrounds, bankNames, cardExample, cardLook, COUNTRIES, countryOfCurrency, PALETTE } from "../card-look";
import { allCurrencies, findCurrencyByCode } from "../currencies";
import { REGIONS, regionOf, todayIn, validTimezone, weekStartOf } from "../regions";
import { currencyDecimals, makeFormatters } from "../format";
import { parseQuickEntry } from "../quick-parse";

let client: PGlite, db: AppDb;
const me = { workspace: "w", actor: "u" }, viewer = { workspace: "w", actor: "v" }, stranger = { workspace: "w", actor: "x" };
const card = { name: "Rogers Mastercard", last4: "1234", limit: 5000, statementDay: 20, dueDay: 11, bank: null, network: null, holder: "Sam Lee" };
const today = "2026-12-01";

beforeAll(async () => {
  client = new PGlite();
  const local = drizzle(client);
  await migrate(local, { migrationsFolder: "./drizzle" });
  db = local as unknown as AppDb;
}, 60000);
beforeEach(async () => {
  await client.exec(`TRUNCATE users, workspaces CASCADE;
    INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x'),('v','v@demo.test','x'),('x','x@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u'),('other','Other','x');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner'),('w','v','viewer'),('other','x','owner');
    INSERT INTO accounts(id,workspace_id,name,type,initial_balance) VALUES ('bank','w','Bank','bank',3000),('far','other','Far','bank',100);`);
});
afterAll(async () => { await client?.close(); });
const count = async (t: string) => Number((await client.query<{ n: number }>(`SELECT count(*) AS n FROM ${t}`)).rows[0].n);
const add = (id = "c1", owed = 400, on = today) => createCard(db, me, id, card, owed, on);

describe("cards as accounts", () => {
  it("starts below zero by what is owed, and leaves the bank alone", async () => {
    expect(await add()).toBe(true);
    expect((await client.query("SELECT id, type, initial_balance FROM accounts WHERE workspace_id='w' ORDER BY id")).rows).toEqual([
      { id: "bank", type: "bank", initial_balance: "3000.00" }, { id: "c1", type: "card", initial_balance: "-400.00" }]);
    expect(await count("transactions")).toBe(0);
    expect((await listCards(db, me, today))[0]).toMatchObject({ name: "Rogers Mastercard", owed: 400, limit: 5000, statementDay: 20 });
  });

  it("saves a retried card once, and keeps several cards apart", async () => {
    await add(); expect(await add()).toBe(true);
    await createCard(db, me, "c2", { ...card, name: "Tims" }, 25.5, today);
    expect((await listCards(db, me, today)).map((c) => [c.name, c.owed])).toEqual([["Rogers Mastercard", 400], ["Tims", 25.5]]);
  });

  it("counts purchases once: paying is a transfer, and a retry pays once", async () => {
    await add();
    await client.exec(`INSERT INTO transactions(id,workspace_id,type,amount,date,account_id) VALUES ('t','w','expense',80,'2026-12-01','c1')`);
    const p = { id: "p1", card: "c1", from: "bank", amount: 300, date: today };
    expect(await payCard(db, me, p)).toBe(true);
    expect(await payCard(db, me, p)).toBe(true);
    expect(await payCard(db, me, { ...p, amount: 301 })).toBe(false);
    expect(await count("transfers")).toBe(1);
    expect(await count("transactions")).toBe(1);
    expect((await listCards(db, me, today))[0].owed).toBe(180);
  });

  it("refuses viewers, strangers, other trackers, card-to-card and archived cards", async () => {
    await add(); await createCard(db, me, "c2", card, 0, today);
    const p = { id: "p", card: "c1", from: "bank", amount: 10, date: today };
    for (const s of [viewer, stranger]) {
      expect(await createCard(db, s, "n", card, 5, today)).toBe(false);
      expect(await createCard(db, s, "c1", card, 5, today)).toBe(false);
      expect(await updateCard(db, s, "c1", { ...card, name: "Mine" }, today)).toBe(false);
      expect(await saveStatement(db, s, "c1", today, 5)).toBe(false);
      expect(await payCard(db, s, p)).toBe(false);
    }
    expect(await listCards(db, stranger, today)).toEqual([]);
    expect(await payCard(db, me, { ...p, from: "far" })).toBe(false);
    expect(await payCard(db, me, { ...p, from: "c2" })).toBe(false);
    expect(await payCard(db, me, { ...p, card: "bank", from: "c1" })).toBe(false);
    await client.exec("UPDATE accounts SET archived=true WHERE id='c1'");
    expect(await payCard(db, me, p)).toBe(false);
    expect(await count("transfers")).toBe(0);
    expect(await count("accounts")).toBe(4);
  });

  it("editing changes details but never the balance, including on an older card account", async () => {
    await client.exec("INSERT INTO accounts(id,workspace_id,name,type,initial_balance) VALUES ('old','w','Card','card',-50)");
    expect((await listCards(db, me, today))[0]).toMatchObject({ owed: 50, limit: null, owedAtClose: null });
    expect(await updateCard(db, me, "old", { ...card, name: "TD Visa", last4: null, limit: null }, today)).toBe(true);
    expect((await listCards(db, me, today))[0]).toMatchObject({ name: "TD Visa", owed: 50, dueDay: 11, holder: "Sam Lee" });
    expect(await updateCard(db, me, "old", { ...card, bank: "My Credit Union", network: "visa", holder: null }, today)).toBe(true);
    expect((await listCards(db, me, today))[0]).toMatchObject({ owed: 50, bank: "My Credit Union", network: "visa", holder: null });
    expect(await updateCard(db, me, "bank", card, today)).toBe(false);
  });
});

describe("statements", () => {
  it("works out what is left of the last statement and compares it with the bank's", async () => {
    await add("c1", 100, "2026-11-01");
    await client.exec(`INSERT INTO transactions(id,workspace_id,type,amount,date,account_id) VALUES
      ('a','w','expense',200,'2026-11-20','c1'),('b','w','expense',70,'2026-11-21','c1')`);
    await payCard(db, me, { id: "p", card: "c1", from: "bank", amount: 120, date: "2026-11-25" });
    const [c] = await listCards(db, me, today);
    expect(c.owed).toBe(250);
    expect(cardStatus(c, today)).toMatchObject({ close: "2026-11-20", due: "2026-12-11", statement: 300, remaining: 180, overdue: false, used: 5, difference: null });
    expect(cardStatus(c, "2026-12-12").overdue).toBe(true);
    await saveStatement(db, me, "c1", "2026-11-20", 320);
    const [checked] = await listCards(db, me, today);
    expect(cardStatus(checked, today)).toMatchObject({ statement: 320, remaining: 200, difference: 20 });
    expect(checked.owed).toBe(250);
  });

  it("does not guess a statement from before the card was added", async () => {
    await add();
    const [c] = await listCards(db, me, today);
    expect(cardStatus(c, today)).toMatchObject({ statement: null, remaining: null, difference: null });
    // The bill was part paid before the card was added: no more can be due than is owed.
    await saveStatement(db, me, "c1", "2026-11-20", 900);
    const [entered] = await listCards(db, me, today);
    expect(cardStatus(entered, today)).toMatchObject({ remaining: 400, difference: null });
  });

  it("reminds 3 days before, on the day and once when late, and stops when the bill is paid", async () => {
    await add("c1", 100, "2026-11-01");
    await createCard(db, me, "c2", { ...card, statementDay: null }, 50, "2026-11-01");
    const names = async (day: string) => (await claimCardReminders(db, day)).map((r) => r.kind === "bill" ? ["bill", r.close] : [r.name, r.due, r.remaining, r.days]);
    expect(await names("2026-11-20")).toEqual([]);
    expect(await names("2026-11-21")).toEqual([["bill", "2026-11-20"]]);
    expect(await names("2026-11-22")).toEqual([]);
    expect(await names("2026-12-07")).toEqual([]);
    expect(await names("2026-12-08")).toEqual([["Rogers Mastercard", "2026-12-11", 100, 3]]);
    expect(await names("2026-12-08")).toEqual([]);
    expect(await names("2026-12-10")).toEqual([]);
    await payCard(db, me, { id: "part", card: "c1", from: "bank", amount: 40, date: "2026-12-10" });
    expect(await names("2026-12-11")).toEqual([["Rogers Mastercard", "2026-12-11", 60, 0]]);
    expect(await names("2026-12-12")).toEqual([["Rogers Mastercard", "2026-12-11", 60, -1]]);
    expect(await names("2026-12-13")).toEqual([]);
    // The next bill starts again. Its total and due date are typed in from the bill.
    expect(await names("2026-12-22")).toEqual([["bill", "2026-12-20"]]);
    expect(await saveStatement(db, me, "c1", "2026-12-20", 75, "2027-01-15")).toBe(true);
    expect(cardStatus((await listCards(db, me, "2027-01-11"))[0], "2027-01-11")).toMatchObject({ due: "2027-01-15", remaining: 75, overdue: false });
    expect(await names("2027-01-11")).toEqual([]);
    expect(await names("2027-01-12")).toEqual([["Rogers Mastercard", "2027-01-15", 75, 3]]);
    // A bill that is already entered needs no "enter it" reminder.
    await saveStatement(db, me, "c1", "2027-01-20", 60);
    expect(await names("2027-01-21")).toEqual([]);
    expect(await names("2027-02-11")).toEqual([["Rogers Mastercard", "2027-02-11", 60, 0]]);
    await payCard(db, me, { id: "rest", card: "c1", from: "bank", amount: 60, date: "2027-02-11" });
    expect(await names("2027-02-12")).toEqual([]);
    await client.exec("UPDATE accounts SET archived=true WHERE id='c1'");
    expect(await names("2027-02-21")).toEqual([]);
  });

  it("shows the minimum payment, a month of interest and cashback, only when they are known", async () => {
    await createCard(db, me, "c1", { ...card, apr: 20, cashbackRate: 1.5, network: "rupay" }, 0, "2026-11-01");
    await client.exec(`INSERT INTO transactions(id,workspace_id,type,amount,date,account_id) VALUES
      ('a','w','expense',600,'2026-11-10','c1'),('b','w','expense',200,'2026-11-25','c1')`);
    await saveStatement(db, me, "c1", "2026-11-20", 600, "2026-12-11", 25);
    const [c] = await listCards(db, me, today);
    expect(c).toMatchObject({ network: "rupay", apr: 20, cashbackRate: 1.5, statementMinimum: 25 });
    expect(cardStatus(c, today)).toMatchObject({ remaining: 600, minimum: 25, interest: 10, cashback: 3 });
    await payCard(db, me, { id: "p", card: "c1", from: "bank", amount: 600, date: today });
    expect(cardStatus((await listCards(db, me, today))[0], today)).toMatchObject({ remaining: 0, minimum: null, interest: null, cashback: 3 });
    // Editing keeps the bill's figures, and a card without rates shows none of this.
    expect(await updateCard(db, me, "c1", { ...card, apr: null, cashbackRate: null }, today)).toBe(true);
    expect(cardStatus((await listCards(db, me, today))[0], today)).toMatchObject({ interest: null, cashback: null });
    expect(await createCard(db, me, "bad", { ...card, network: "nonsense" }, 0, today).catch(() => "refused")).toBe("refused");
  });

  it("handles short months and the year end", () => {
    expect(lastClose("2027-02-28", 31)).toBe("2027-02-28");
    expect(lastClose("2027-01-05", 20)).toBe("2026-12-20");
    expect(dueAfter("2026-12-20", 11)).toBe("2027-01-11");
    expect(dueAfter("2026-12-05", 26)).toBe("2026-12-26");
    expect(dueAfter("2027-01-31", 31)).toBe("2027-02-28");
  });
});

it("spots card payments logged as spending, without flagging ordinary bills", () => {
  const cards = [{ name: "Rogers Mastercard" }];
  expect(looksLikeCardPayment("", "Credit card payments", cards)).toBe(true);
  expect(looksLikeCardPayment("Rogers payment", "", cards)).toBe(true);
  expect(looksLikeCardPayment("Rogers bill", "Phone & internet", cards)).toBe(false);
  expect(looksLikeCardPayment("Costco", "Groceries", cards)).toBe(false);
});

it("understands which card paid, without mistaking a shop for a card", () => {
  const parse = (text: string) => parseQuickEntry(text, { today, categories: [{ id: "g", name: "Groceries" }], accounts: [
    { id: "r", name: "Rogers Mastercard", card: true }, { id: "t", name: "Tims", card: true },
    { id: "v1", name: "TD Visa", card: true }, { id: "v2", name: "TD Infinite", card: true }] });
  expect(parse("40 costco groceries on rogers")).toMatchObject({ accountId: "r", note: "Costco groceries", categoryId: "g" });
  expect(parse("12 lunch with tims yesterday")).toMatchObject({ accountId: "t", date: "2026-11-30", note: "Lunch" });
  expect(parse("60 fuel td visa")).toMatchObject({ accountId: "v1", note: "Fuel" });
  expect(parse("60 fuel on td").accountId).toBeUndefined();
  expect(parse("4 Tim Hortons").accountId).toBeUndefined();
  expect(parse("80 Rogers phone bill").accountId).toBeUndefined();
});

describe("card look", () => {
  const look = (name: string, more = {}, country: string | null = "CA") => cardLook({ name, bank: null, network: null, holder: null, last4: null, ...more }, country);
  it("reads the bank and network from the name, and lets what was entered win", () => {
    expect(look("Rogers Mastercard")).toMatchObject({ bank: "Rogers Bank", network: "Mastercard" });
    expect(look("Tims card")).toMatchObject({ bank: "Tims Financial", network: null });
    expect(look("TD Visa")).toMatchObject({ bank: "TD", network: "Visa" });
    expect(look("Amex Cobalt")).toMatchObject({ bank: "American Express", network: "Amex" });
    expect(look("Scotia Amex")).toMatchObject({ bank: "Scotiabank", network: "Amex" });
    expect(look("Everyday")).toMatchObject({ bank: null, network: null });
    expect(look("TD Visa", { bank: "My Credit Union", network: "mastercard" })).toMatchObject({ bank: "My Credit Union", network: "Mastercard" });
  });
  it("only knows the banks of the tracker's own country", () => {
    expect(countryOfCurrency("CAD")).toBe("CA");
    expect(countryOfCurrency("INR")).toBe("IN");
    expect(countryOfCurrency("EUR")).toBeNull();
    expect(look("HDFC Regalia RuPay", {}, "IN")).toMatchObject({ bank: "HDFC Bank", network: "RuPay" });
    expect(look("Chase Sapphire Visa", {}, "US")).toMatchObject({ bank: "Chase", network: "Visa" });
    expect(look("Barclaycard Rewards", {}, "GB").bank).toBe("Barclaycard");
    // A Canadian bank means nothing in an Indian tracker, and no country means no guesses.
    expect(look("Rogers Mastercard", {}, "IN")).toMatchObject({ bank: null, network: "Mastercard" });
    expect(look("Rogers Mastercard", {}, null).bank).toBeNull();
    expect(bankNames("IN")).toContain("HDFC Bank");
    expect(bankNames("IN")).not.toContain("Rogers Bank");
    expect(bankNames(null)).toEqual([]);
    expect(bankNames("JP")).toEqual([]);
    expect(cardExample("IN")).toBe("For example, HDFC Bank Visa");
    expect(cardExample(null)).toBe("For example, Everyday Visa");
    // Unknown banks still get a steady colour of their own.
    expect(look("Sparkasse Gold", {}, null).ground).toBe(look("Sparkasse Gold", {}, "CA").ground);
    expect(PALETTE).toContain(look("Sparkasse Gold", {}, null).ground);
  });
  it("recognises every suggested bank, and keeps white text readable on every colour", () => {
    const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
    for (const country of COUNTRIES) {
      const grounds = bankGrounds(country);
      bankNames(country).forEach((b, i) => expect(look("x", { bank: b }, country), `${country} ${b}`).toMatchObject({ bank: b, ground: grounds[i] }));
      for (const g of [...grounds, ...PALETTE]) expect(1.05 / (light(g) + 0.05), g).toBeGreaterThan(4.5);
    }
  });
});

it("writes currencies without cents with no decimals, and starts the week where the country does", () => {
  expect(makeFormatters("¥", "ja-JP", "JPY").money(1234.4)).toBe("¥1,234");
  expect(makeFormatters("₩", "ko-KR", "KRW").balanceMoney(-5000)).toBe("−₩5,000");
  expect(makeFormatters("C$", "en-CA", "CAD").money(1234.5)).toBe("C$1,234.50");
  expect(makeFormatters("$", "en-US").money(2)).toBe("$2.00");
  expect(currencyDecimals("KWD")).toBe(2);
  expect(weekStartOf("en-CA")).toBe(0);
  expect(weekStartOf("en-GB")).toBe(1);
  expect(weekStartOf("fr-FR")).toBe(1);
  expect(weekStartOf(null)).toBe(1);
});

describe("regions", () => {
  it("knows each country's currency, number format and time zone", () => {
    expect(regionOf("ca")).toMatchObject({ code: "CA", name: "Canada", currency: "CAD", locale: "en-CA", timezone: "America/Toronto" });
    expect(regionOf("FR")).toMatchObject({ currency: "EUR", locale: "fr-FR" });
    expect(regionOf("ZZ")).toBeNull();
    expect(regionOf(null)).toBeNull();
    for (const r of REGIONS) {
      expect(validTimezone(r.timezone), r.code).toBe(r.timezone);
      expect(findCurrencyByCode(r.currency), r.code).toBeTruthy();
      expect(() => new Intl.NumberFormat(r.locale), r.code).not.toThrow();
      // Amounts stay in Latin digits whatever the country.
      expect(new Intl.NumberFormat(r.locale).format(1234567.5), r.code).toMatch(/^[0-9.,'’\s\u00a0\u202f]+$/);
    }
    expect(new Set(REGIONS.map((r) => r.code)).size).toBe(REGIONS.length);
  });
  it("offers every currency, and refuses ones that don't exist", () => {
    expect(findCurrencyByCode("CAD")).toMatchObject({ symbol: "C$" });
    expect(findCurrencyByCode("MXN")).toMatchObject({ code: "MXN", label: "Mexican Peso" });
    expect(findCurrencyByCode("NGN")).toBeTruthy();
    expect(findCurrencyByCode("XXQ")).toBeUndefined();
    expect(allCurrencies().length).toBeGreaterThan(100);
  });
  it("works out today in the tracker's own time zone", () => {
    const now = new Date("2026-12-11T06:00:00Z"); // when the daily job runs
    expect(todayIn("America/Toronto", now)).toBe("2026-12-11");
    expect(todayIn("Australia/Sydney", now)).toBe("2026-12-11");
    expect(todayIn("Pacific/Honolulu", now)).toBe("2026-12-10");
    expect(todayIn(null, now)).toBe("2026-12-11");
    expect(todayIn("Not/AZone", now)).toBe("2026-12-11");
    expect(validTimezone("Not/AZone")).toBeNull();
  });
  it("reminds about a card on the tracker's own date", async () => {
    await createCard(db, me, "c1", card, 100, "2026-11-01");
    await client.exec("INSERT INTO app_settings(workspace_id, timezone) VALUES ('w','Pacific/Honolulu')");
    // 06:00 UTC on the 8th is still the 7th in Honolulu: four days before the 11th, so not yet.
    expect(await claimCardReminders(db, new Date("2026-12-08T06:00:00Z"))).toEqual([]);
    expect((await claimCardReminders(db, new Date("2026-12-09T06:00:00Z"))).map((r) => r.kind)).toEqual(["due"]);
  });
});
