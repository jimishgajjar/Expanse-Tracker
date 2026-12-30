import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";

const mock = vi.hoisted(() => ({ db: null as unknown, role: "owner" }));
vi.mock("../db", () => ({ getDb: async () => mock.db }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("../workspace", async (real) => ({ ...(await real<object>()), getActiveWorkspaceId: async () => "w", getActiveRole: async () => mock.role }));

import { createRecurring, findPastPayments, updateRecurring } from "../actions";
import { emiPayment, emiPlan, planName } from "../emi";

const rule = (extra = {}) => ({ amount: 50, frequency: "monthly", nextDate: "2027-01-25", maxOccurrences: 24, occurrenceCount: 13, ...extra });

describe("instalment maths", () => {
  it("works out the payment the way banks do", () => {
    expect(emiPayment(1200, 0, 24, "monthly")).toBe(50);
    expect(emiPayment(100000, 12, 12, "monthly")).toBe(8884.88);
    expect(emiPayment(1000, 10, 1, "yearly")).toBe(1100);
    for (const bad of [[0, 5, 12], [100, -1, 12], [100, 5, 0], [100, 5, 1.5], [NaN, 5, 12]]) expect(emiPayment(bad[0], bad[1], bad[2], "monthly")).toBeNull();
  });
  it("shows what is paid, what is left and the last date", () => {
    expect(emiPlan(rule())).toMatchObject({ paid: 13, left: 11, percent: 54, paidAmount: 650, leftAmount: 550, total: 1200, lastDate: "2027-11-25", interest: null, rate: null });
    expect(emiPlan(rule({ maxOccurrences: null }))).toBeNull();
    expect(emiPlan(rule({ occurrenceCount: 24 }))).toMatchObject({ left: 0, leftAmount: 0, paidAmount: 1200, lastDate: null, percent: 100 });
    // A total entered by hand is the total, even when the payments don't add up to it exactly.
    expect(emiPlan(rule({ totalAmount: 1199.5 }))).toMatchObject({ total: 1199.5, leftAmount: 549.5 });
  });
  it("splits interest from the amount, using the real payments", () => {
    const loan = rule({ amount: 8884.88, maxOccurrences: 12, occurrenceCount: 0, principal: 100000, interestRate: 12 });
    expect(emiPlan(loan)).toMatchObject({ interest: 6618.56, interestLeft: 6618.56, rate: 12 });
    // After 6 payments a 12% loan of 100,000 still owes 51,492.
    const half = emiPlan({ ...loan, occurrenceCount: 6 })!;
    expect(half.leftAmount - half.interestLeft!).toBeCloseTo(51492.1, 0);
    expect(emiPlan({ ...loan, occurrenceCount: 12 })).toMatchObject({ interestLeft: 0, left: 0 });
    // Rounding to the cent is not interest, and payments that fall short never show as negative interest.
    expect(emiPlan(rule({ amount: 41.67, principal: 1000 }))).toMatchObject({ interest: 0, rate: 0 });
    expect(emiPlan(rule({ principal: 5000 }))).toMatchObject({ interest: 0 });
  });
  it("adds up to the price when there is no interest", () => {
    // 24 payments of 41.66 are 16 cents short of 1,000; the last one makes it up.
    const phone = rule({ amount: 41.66, principal: 1000, interestRate: 0 });
    expect(emiPlan(phone)).toMatchObject({ total: 1000, paidAmount: 541.58, leftAmount: 458.42, interest: 0 });
    expect(emiPlan({ ...phone, occurrenceCount: 24 })).toMatchObject({ paidAmount: 1000, leftAmount: 0 });
    expect(emiPlan({ ...phone, totalAmount: 1010 })).toMatchObject({ total: 1010 });
  });
  it("knows numbered payments belong together", () => {
    expect(planName("Phone instalment 4 (Sam)")).toBe(planName("Phone instalment (Sam)"));
    expect(planName("फ़ोन 2")).not.toBe("");
    expect(planName("12")).toBe("");
  });
});

describe("saving a plan", () => {
  const pg = new PGlite();
  const input = { type: "expense", amount: 50, note: "Phone instalment (Sam)", accountId: "bank", frequency: "monthly", nextDate: "2027-01-25", commitmentType: "emi", maxOccurrences: 24, occurrenceCount: 13, principal: 1100, interestRate: 8.5 };
  const row = async (id: string) => (await pg.query<Record<string, unknown>>("SELECT occurrence_count AS paid,max_occurrences AS months,principal::text,interest_rate::text AS rate FROM recurring WHERE id=$1", [id])).rows[0];
  beforeAll(async () => {
    mock.db = drizzle(pg, { schema });
    await migrate(mock.db as never, { migrationsFolder: "./drizzle" });
    await pg.exec(`INSERT INTO users(id,email,password_hash) VALUES('a','a@example.test','x');
      INSERT INTO workspaces(id,name,owner_id) VALUES('w','Home','a'),('other','Other','a');
      INSERT INTO accounts(id,workspace_id,name,type) VALUES('bank','w','Bank','bank'),('cash','w','Cash','cash'),('far','other','Bank','bank');
      INSERT INTO transactions(id,workspace_id,account_id,date,type,amount,note) VALUES
        ('1','w','bank','2026-10-25','expense',50,'Phone instalment 1 (Sam)'),('2','w','bank','2026-11-25','expense',50,'Phone instalment 2 (Sam)'),
        ('3','w','bank','2026-12-25','expense',50,'phone instalment (Sam)'),('4','w','bank','2026-12-26','expense',50,'Dinner'),
        ('5','w','bank','2026-12-25','expense',51,'Phone instalment (Sam)'),('6','w','cash','2026-12-25','expense',50,'Phone instalment (Sam)'),
        ('7','other','far','2026-12-25','expense',50,'Phone instalment (Sam)'),('8','w','bank','2027-01-25','expense',50,'Phone instalment (Sam)'),
        ('9','w','bank','2026-12-25','income',50,'Phone instalment (Sam)');`);
  }, 60000);
  afterAll(() => pg.close());

  it("keeps the plan, and an edit that leaves it out changes nothing", async () => {
    const made = await createRecurring(input);
    if (!made.ok) throw new Error(made.error);
    const id = made.data!.id;
    expect(await row(id)).toEqual({ paid: 13, months: 24, principal: "1100.00", rate: "8.500" });
    const older = { ...input, principal: undefined, interestRate: undefined, occurrenceCount: undefined, note: "Renamed" };
    expect(await updateRecurring(id, older)).toMatchObject({ ok: true });
    expect(await row(id)).toMatchObject({ paid: 13, principal: "1100.00", rate: "8.500" });
    expect(await updateRecurring(id, { ...input, commitmentType: "bill" })).toMatchObject({ ok: true });
    expect(await row(id)).toMatchObject({ principal: null, rate: null });
  });
  it("refuses numbers that can't be right, and people who can only look", async () => {
    expect(await createRecurring({ ...input, occurrenceCount: 25 })).toMatchObject({ ok: false, error: "Already paid can't be more than the number of payments" });
    for (const bad of [{ interestRate: 101 }, { interestRate: -1 }, { principal: 0 }, { occurrenceCount: -1 }, { maxOccurrences: 0 }]) expect((await createRecurring({ ...input, ...bad })).ok).toBe(false);
    mock.role = "viewer";
    expect(await createRecurring(input)).toMatchObject({ ok: false, error: expect.stringContaining("editing access") });
    mock.role = "owner";
  });
  it("counts only this plan's earlier payments from the same account", async () => {
    const find = { accountId: "bank", amount: 50, note: "Phone instalment (Sam)", before: "2027-01-25" };
    expect(await findPastPayments(find)).toEqual({ count: 3, first: "2026-10-25", last: "2026-12-25" });
    expect(await findPastPayments({ ...find, amount: 50.03 })).toMatchObject({ count: 3 });
    expect(await findPastPayments({ ...find, note: "" })).toBeNull();
    expect(await findPastPayments({ ...find, accountId: "far" })).toBeNull();
    expect(await findPastPayments({ ...find, amount: 0 })).toBeNull();
  });
});
