import { expect, it } from "vitest";
import { safeToSpend } from "../safe-to-spend";
import type { AccountDTO, RecurringDTO } from "../queries";

const acct = (id: string, type: string, balance: number, archived = false): AccountDTO =>
  ({ id, name: id, type, icon: "", color: "", initialBalance: 0, income: 0, expense: 0, balance, archived });
const rule = (type: "income" | "expense", amount: number, nextDate: string, extra: Partial<RecurringDTO> = {}): RecurringDTO => ({
  id: `${type}${amount}`, type, amount, note: "", accountId: "a", categoryId: null, frequency: "monthly", nextDate, endDate: null,
  maxOccurrences: null, occurrenceCount: 0, alertsEnabled: false, remindDaysBefore: 1, commitmentType: "bill", autoPost: true,
  totalAmount: null, priceHistory: [], ...extra,
});

const accounts = [acct("chq", "bank", 2400), acct("cash", "cash", 100), acct("save", "savings", 9000), acct("visa", "card", -800), acct("old", "bank", 500, true)];

it("counts everyday money and the bills due before the next pay", () => {
  const r = safeToSpend(accounts, [
    rule("income", 2600, "2026-12-05"),
    rule("expense", 52.33, "2026-11-30"),
    rule("expense", 20, "2026-12-01", { frequency: "weekly" }),
    rule("expense", 1800, "2026-12-15"), // after payday
  ], "2026-11-28");
  expect(r).toMatchObject({ payday: "2026-12-05", basis: "income", days: 7, available: 2500, billCount: 2 });
  expect(r.bills).toBeCloseTo(72.33, 2);
  expect(r.safe).toBeCloseTo(1627.67, 2);
  expect(r.perDay).toBeCloseTo(232.52, 1);
});

it("falls back to the end of the month and skips ended rules", () => {
  const r = safeToSpend(accounts, [rule("expense", 99, "2026-11-29", { endDate: "2026-11-01" }), rule("expense", 40, "2026-11-29", { maxOccurrences: 3, occurrenceCount: 3 })], "2026-11-28");
  expect(r).toMatchObject({ payday: "2026-11-30", basis: "month-end", bills: 0, cards: 800, safe: 1700 });
});

it("adds a what-if monthly cost in proportion to the days left", () => {
  const r = safeToSpend(accounts, [rule("income", 2600, "2026-12-28")], "2026-11-28", 300);
  expect(r.bills).toBeCloseTo(300, 5);
});
