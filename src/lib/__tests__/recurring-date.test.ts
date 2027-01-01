import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";

const mock = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../db", () => ({ getDb: async () => mock.db }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("../workspace", async (real) => ({ ...(await real<object>()), getActiveWorkspaceId: async () => "w", getActiveRole: async () => "owner" }));

import { createRecurring, updateRecurring } from "../actions";
import { perMonth } from "../commitments";
import { emiPlan } from "../emi";
import { getRecurring, processRecurring } from "../queries";
import { advanceRecurringDate, dueDayOf, keptDueDay } from "../recurring-date";
import { findRegularPayments } from "../regular-payments";

/** Steps the way the scheduler does when it is run once for every payment. */
const walk = (start: string, freq: string, steps: number) => {
  const out: string[] = [];
  let date = start, kept: number | null = null;
  for (let i = 0; i < steps; i++) {
    const day = dueDayOf(date, kept);
    date = advanceRecurringDate(date, freq, day);
    kept = keptDueDay(date, freq, day);
    out.push(date);
  }
  return out;
};

describe("the next date", () => {
  it("goes back to its own day after a shorter month", () => {
    expect(walk("2026-12-31", "monthly", 5)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
    expect(walk("2027-01-30", "monthly", 3)).toEqual(["2027-02-28", "2027-03-30", "2027-04-30"]);
    expect(walk("2027-01-29", "monthly", 2)).toEqual(["2027-02-28", "2027-03-29"]);
    expect(walk("2028-01-30", "monthly", 2)).toEqual(["2028-02-29", "2028-03-30"]);
    expect(walk("2028-02-29", "yearly", 4)).toEqual(["2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("leaves every other schedule as it was", () => {
    expect(walk("2027-01-25", "monthly", 3)).toEqual(["2027-02-25", "2027-03-25", "2027-04-25"]);
    expect(walk("2027-01-28", "monthly", 2)).toEqual(["2027-02-28", "2027-03-28"]);
    expect(walk("2027-04-30", "monthly", 1)).toEqual(["2027-05-30"]);
    expect(walk("2027-01-31", "weekly", 4)).toEqual(["2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"]);
    expect(advanceRecurringDate("2027-02-28", "weekly", 31)).toBe("2027-03-07");
  });
  it("repeats every two weeks, across months and years, on the same weekday", () => {
    expect(walk("2026-12-24", "biweekly", 4)).toEqual(["2027-01-07", "2027-01-21", "2027-02-04", "2027-02-18"]);
    expect(walk("2027-01-31", "biweekly", 3)).toEqual(["2027-02-14", "2027-02-28", "2027-03-14"]);
    expect(keptDueDay("2027-02-28", "biweekly", 31)).toBeNull();
    expect(perMonth(1200, "biweekly")).toBe(2600);
  });
  it("keeps the day only while a shorter month moves the date", () => {
    expect(keptDueDay("2027-02-28", "monthly", 31)).toBe(31);
    for (const [date, freq, day] of [["2027-03-31", "monthly", 31], ["2027-02-27", "monthly", 31], ["2027-02-28", "weekly", 31], ["2027-02-28", "monthly", null]] as const)
      expect(keptDueDay(date, freq, day)).toBeNull();
  });
  it("shows the right last payment of an instalment plan", () => {
    const plan = { amount: 50, frequency: "monthly", nextDate: "2027-02-28", maxOccurrences: 24, occurrenceCount: 22 };
    expect(emiPlan({ ...plan, dueDay: 31 })!.lastDate).toBe("2027-03-31");
    expect(emiPlan(plan)!.lastDate).toBe("2027-03-28");
  });
  it("suggests the real day for a payment last seen in a shorter month", () => {
    const seen = (dates: string[], today: string) => findRegularPayments(dates.map((date) => ({ type: "expense" as const, note: "Gym membership", amount: 30, date, accountId: "a", categoryId: null })), [], today)[0];
    expect(seen(["2026-12-31", "2027-01-31", "2027-02-28"], "2027-03-02")).toMatchObject({ nextDate: "2027-03-31", dueDay: null });
    expect(seen(["2026-11-30", "2026-12-31", "2027-01-31"], "2027-02-02")).toMatchObject({ nextDate: "2027-02-28", dueDay: 31 });
  });
});

describe("saved schedules", () => {
  const pg = new PGlite();
  const input = { type: "expense", amount: 900, note: "Rent", accountId: "bank", frequency: "monthly", nextDate: "2026-12-31", commitmentType: "bill" };
  const row = async (id: string) => (await pg.query("SELECT next_date::text AS next,due_day AS day FROM recurring WHERE id=$1", [id])).rows[0];
  const add = async (extra = {}) => {
    const made = await createRecurring({ ...input, ...extra });
    if (!made.ok) throw new Error(made.error);
    return made.data!.id;
  };
  const runOn = async (day: string) => { vi.setSystemTime(new Date(`${day}T12:00:00`)); await processRecurring(); };
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-30T12:00:00") });
    mock.db = drizzle(pg, { schema });
    await migrate(mock.db as never, { migrationsFolder: "./drizzle" });
    await pg.exec(`INSERT INTO users(id,email,password_hash) VALUES('a','a@example.test','x');
      INSERT INTO workspaces(id,name,owner_id) VALUES('w','Home','a');
      INSERT INTO accounts(id,workspace_id,name,type) VALUES('bank','w','Bank','bank');`);
  }, 60000);
  beforeEach(async () => { await pg.exec("DELETE FROM transactions; DELETE FROM recurring"); });
  afterAll(async () => { vi.useRealTimers(); await pg.close(); });
  const posted = async () => (await pg.query<{ date: string }>("SELECT date::text FROM transactions ORDER BY date")).rows.map((r) => r.date);

  it("records rent on the right day every month, run monthly or all at once", async () => {
    const id = await add();
    await runOn("2027-01-31");
    expect(await row(id)).toEqual({ next: "2027-02-28", day: 31 });
    expect((await getRecurring())[0]).toMatchObject({ nextDate: "2027-02-28", dueDay: 31 });
    await runOn("2027-02-28");
    expect(await row(id)).toEqual({ next: "2027-03-31", day: null });
    await runOn("2027-04-30");
    const monthly = ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"];
    expect(await posted()).toEqual(monthly);
    await pg.exec("DELETE FROM transactions; DELETE FROM recurring");
    await add();
    await runOn("2027-04-30");
    expect(await posted()).toEqual(monthly);
  });
  it("survives an edit in February, and a new date starts afresh", async () => {
    const id = await add();
    await runOn("2027-01-31");
    const edit = { ...input, note: "Rent, new flat", nextDate: "2027-02-28" };
    expect(await updateRecurring(id, edit)).toMatchObject({ ok: true });
    expect(await row(id)).toEqual({ next: "2027-02-28", day: 31 });
    expect(await updateRecurring(id, { ...edit, nextDate: "2027-03-15" })).toMatchObject({ ok: true });
    expect(await row(id)).toEqual({ next: "2027-03-15", day: null });
  });
  it("moves pay that is added by hand along without adding it a second time", async () => {
    const id = await add({ type: "income", note: "Salary", amount: 1300, frequency: "biweekly", nextDate: "2027-01-07", commitmentType: "other", autoPost: false });
    await runOn("2027-01-07");
    expect(await row(id)).toEqual({ next: "2027-01-21", day: null });
    await runOn("2027-02-20");
    expect(await row(id)).toEqual({ next: "2027-03-04", day: null });
    expect(await posted()).toEqual([]);
    expect((await getRecurring())[0]).toMatchObject({ frequency: "biweekly", autoPost: false });
  });
  it("saves the real day of a suggestion, and refuses one that can't be right", async () => {
    expect(await row(await add({ nextDate: "2027-02-28", dueDay: 31 }))).toEqual({ next: "2027-02-28", day: 31 });
    expect(await row(await add({ nextDate: "2027-02-20", dueDay: 31 }))).toEqual({ next: "2027-02-20", day: null });
    expect(await createRecurring({ ...input, dueDay: 32 })).toMatchObject({ ok: false });
  });
});
