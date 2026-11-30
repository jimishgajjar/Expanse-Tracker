import { expect, it } from "vitest";
import { parseQuickEntry } from "../quick-parse";

const opts = {
  today: "2026-11-28", // a Saturday
  categories: [
    { id: "gro", name: "Groceries" }, { id: "eat", name: "Eating out" }, { id: "sal", name: "Salary" },
    { id: "phone", name: "Phone & internet" },
  ],
  accounts: [{ id: "j", name: "Alex Saving Account" }, { id: "h", name: "Robin Saving Account" }, { id: "cash", name: "Cash" }],
};

it("reads amount, category, account and date from a sentence", () => {
  expect(parseQuickEntry("40 Costco groceries Robin yesterday", opts)).toEqual({
    type: "expense", amount: "40", date: "2026-11-27", accountId: "h", categoryId: "gro", note: "Costco groceries",
  });
});

it("handles currency symbols, commas and income", () => {
  expect(parseQuickEntry("+2,600.50 salary Alex nov 26", opts)).toMatchObject({
    type: "income", amount: "2600.5", date: "2026-11-26", accountId: "j", categoryId: "sal", note: "Salary",
  });
  expect(parseQuickEntry("got $25 refund", opts)).toMatchObject({ type: "income", amount: "25" });
});

it("finds multi-word categories and weekday dates", () => {
  expect(parseQuickEntry("eating out 62 with friends on tuesday cash", opts)).toMatchObject({
    amount: "62", categoryId: "eat", accountId: "cash", date: "2026-11-24", note: "Eating out with friends",
  });
});

it("treats a month later than now as last year", () => {
  expect(parseQuickEntry("dec 20 120 gifts", opts).date).toBe("2025-12-20");
});

it("leaves what it cannot find empty", () => {
  const r = parseQuickEntry("coffee", opts);
  expect(r).toEqual({ type: "expense", note: "Coffee" });
});
