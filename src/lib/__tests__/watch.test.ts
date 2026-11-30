import { expect, it } from "vitest";
import { findPriceRises, findUnusual, type WatchEntry } from "../watch";

let n = 0;
const e = (date: string, note: string, amount: number, extra: Partial<WatchEntry> = {}): WatchEntry =>
  ({ id: `t${++n}`, type: "expense", note, amount, date, accountId: "j", ...extra });
const today = "2026-11-28";

it("spots a subscription that now costs more", () => {
  const rises = findPriceRises([
    e("2026-08-12", "Netflix", 16.49), e("2026-09-12", "Netflix", 16.49), e("2026-10-12", "Netflix", 16.49), e("2026-11-12", "Netflix", 20.99),
    e("2026-09-01", "Walmart", 40), e("2026-10-01", "Walmart", 120), e("2026-11-01", "Walmart", 160), // varies: not a price
  ], today);
  expect(rises).toEqual([{ key: "netflix", note: "Netflix", before: 16.49, now: 20.99, date: "2026-11-12", accountId: "j" }]);
});

it("finds a charge taken twice", () => {
  const found = findUnusual([e("2026-11-20", "Uber Eats", 32.4), e("2026-11-21", "Uber eats", 32.4), e("2026-11-25", "Uber Eats", 18)], today);
  expect(found).toEqual([expect.objectContaining({ kind: "duplicate", amount: 32.4, date: "2026-11-21" })]);
});

it("finds a large first purchase from somewhere new and a bill far above usual", () => {
  const found = findUnusual([
    ...["2026-07-03", "2026-08-03", "2026-09-03", "2026-10-03"].map((d) => e(d, "Hydro One", 85)),
    e("2026-11-03", "Hydro One", 240),
    ...["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel"].map((shop, i) => e(`2026-10-${10 + i}`, shop, 30)),
    ...["2026-11-01", "2026-11-02", "2026-11-03"].map((d) => e(d, "Tim Hortons", 5)), // daily coffee is not a duplicate
    e("2026-11-26", "Best Buy", 899),
  ], today);
  expect(found.map((f) => f.kind)).toEqual(["first-time", "spike"]);
});

it("ignores old activity and income", () => {
  expect(findUnusual([e("2026-06-01", "Old store", 2000), e("2026-11-20", "Payroll", 3000, { type: "income" })], today)).toEqual([]);
});
