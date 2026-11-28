import { expect, it } from "vitest";
import { findRegularPayments, type LedgerEntry } from "../regular-payments";

const e = (date: string, note: string, amount: number, extra: Partial<LedgerEntry> = {}): LedgerEntry =>
  ({ type: "expense", note, amount, date, accountId: "j", categoryId: "phone", ...extra });
const today = "2026-11-27";

it("finds a monthly bill seen three times and predicts the next charge", () => {
  const found = findRegularPayments([
    e("2026-08-25", "Bell mobile bill", 52.33), e("2026-09-25", "Bell mobile bill · Hani", 52.33),
    e("2026-10-25", "Bell Mobile bill", 52.33), e("2026-11-25", "Bell mobile bill", 52.33),
  ], [], today);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ frequency: "monthly", amount: 52.33, seen: 4, nextDate: "2026-12-25", varies: false, categoryId: "phone" });
});

it("marks a bill whose amount moves as varying", () => {
  const [hydro] = findRegularPayments([
    e("2026-08-03", "Hydro One", 80), e("2026-09-02", "Hydro One", 95), e("2026-10-04", "Hydro One", 110), e("2026-11-03", "Hydro One", 90),
  ], [], today);
  expect(hydro.varies).toBe(true);
});

it("ignores irregular spending, one-offs, stopped payments and ones already set up", () => {
  const found = findRegularPayments([
    // Groceries: frequent but irregular
    e("2026-11-01", "Walmart groceries", 40), e("2026-11-04", "Walmart groceries", 120), e("2026-11-19", "Walmart groceries", 65),
    // Stopped in the summer
    e("2026-05-10", "Gym membership", 30), e("2026-06-10", "Gym membership", 30), e("2026-07-10", "Gym membership", 30),
    // Already a subscription
    e("2026-09-12", "Netflix", 20.99), e("2026-10-12", "Netflix", 20.99), e("2026-11-12", "Netflix", 20.99),
  ], [{ type: "expense", note: "Netflix", amount: 20.99, accountId: "j", frequency: "monthly" }], today);
  expect(found).toEqual([]);
});

it("keeps income and spending apart", () => {
  const pay = ["2026-09-30", "2026-10-31", "2026-11-26"].map((d) => e(d, "Payroll deposit", 2600, { type: "income", categoryId: "salary" }));
  const [salary] = findRegularPayments(pay, [], today);
  expect(salary).toMatchObject({ type: "income", frequency: "monthly", categoryId: "salary" });
});
