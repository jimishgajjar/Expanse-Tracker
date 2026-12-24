import { expect, it } from "vitest";
import { draftLetter } from "../money-letter";
import type { MoneyDate } from "../money-date";

const base: MoneyDate = {
  month: "2026-11", income: 6000, expense: 4500, prevIncome: 6000, prevExpense: 4000,
  movers: [{ name: "Groceries", now: 900, before: 600 }, { name: "Eating out", now: 150, before: 300 }],
  overBudget: [{ name: "Groceries", spent: 900, budget: 700 }], uncategorised: 3,
  notes: "", agreed: [], lastAgreed: ["Eating out under 300"], updatedBy: null, updatedAt: null, canEdit: true, saved: false,
};
const money = (n: number) => `$${n.toFixed(2)}`;

it("explains the month, the biggest movers and one suggestion", () => {
  const { text } = draftLetter(base, money);
  expect(text).toContain("In November you spent $4500.00, 13% more than last month");
  expect(text).toContain("You kept $1500.00 (25% of what came in)");
  expect(text).toContain("Groceries rose the most, from $600.00 to $900.00");
  expect(text).toContain("Eating out fell the most");
  expect(text).toContain("Groceries went over its $700.00 budget by $200.00");
});

it("sets a month still running against the same days last month", () => {
  const { text, facts } = draftLetter({ ...base, expense: 5000, prevExpense: 3000, soFar: { income: 6000, expense: 3300, label: "1–10 Oct" } }, money);
  expect(text).toContain("you spent $5000.00, 10% more than the same days last month (1–10 Oct)");
  expect(facts).toContain("the same days last month (1–10 Oct) $3000.00");
});

it("sends only totals and category names to the model", () => {
  const { facts } = draftLetter({ ...base, notes: "private note about Sam's gift" }, money);
  expect(facts).not.toContain("private note");
  expect(facts).toContain("Last month they agreed: Eating out under 300.");
});

it("says plainly when nothing has been recorded", () => {
  const { text } = draftLetter({ ...base, income: 0, expense: 0, movers: [], overBudget: [] }, money);
  expect(text).toMatch(/Nothing has been recorded for November/);
});
