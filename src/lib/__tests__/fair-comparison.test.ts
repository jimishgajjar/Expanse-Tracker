import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";
import { getCategoryDeltas } from "../analytics";
import { comparePeriod, getRange } from "../dates";
import { loadMoneyDate } from "../money-date";
import { getComparison } from "../queries";
import { GET as phoneTotals } from "@/app/api/mobile/analytics/range-totals/route";

const pg = new PGlite();
const database = drizzle(pg, { schema });
vi.mock("../db", () => ({ getDb: async () => database }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("../session", () => ({ getCurrentUser: async () => ({ id: "u" }), getSession: async () => ({ user: { id: "u" }, workspaceId: "w" }) }));
vi.mock("../workspace", async (real) => ({ ...(await real<object>()), getActiveWorkspaceId: async () => "w", getActiveRole: async () => "owner" }));

const TODAY = "2026-12-10";
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00Z`) });
  await migrate(database, { migrationsFolder: "./drizzle" });
  await pg.exec(`INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner');
    INSERT INTO app_settings(workspace_id,currency_code,timezone) VALUES ('w','CAD','UTC') ON CONFLICT DO NOTHING;
    INSERT INTO accounts(id,workspace_id,name,type) VALUES ('a','w','Bank','bank');
    INSERT INTO categories(id,workspace_id,name,kind) VALUES ('food','w','Food','expense');
    INSERT INTO transactions(id,workspace_id,account_id,category_id,type,amount,date) VALUES
      ('n1','w','a','food','expense',100,'2026-11-10'),
      ('n2','w','a','food','expense',900,'2026-11-11'),
      ('d1','w','a','food','expense',150,'2026-12-10'),
      ('d2','w','a','food','expense',40,'2026-12-28');`);
}, 60000);
afterAll(async () => { vi.useRealTimers(); await pg.close(); });

it("compares both sides up to the same day, leaving out later and future entries", async () => {
  expect(await getComparison("month", TODAY, TODAY)).toEqual({ income: 0, expense: 150, prevIncome: 0, prevExpense: 100, label: "1–10 Nov" });
  expect(await getComparison("month", "2026-12-31", "2027-01-05")).toMatchObject({ expense: 190, prevExpense: 1000, label: "November 2026" });
});

it("does the same for each category", async () => {
  const [food] = await getCategoryDeltas(getRange("month", TODAY), comparePeriod("month", TODAY, TODAY));
  expect(food).toMatchObject({ name: "Food", current: 190, soFar: 150, previous: 100 });
  const [done] = await getCategoryDeltas(getRange("month", TODAY), comparePeriod("month", TODAY, "2027-01-05"));
  expect(done).toMatchObject({ current: 190, soFar: 190, previous: 1000 });
});

it("does the same in the monthly check-in", async () => {
  expect(await loadMoneyDate("2026-12")).toMatchObject({ expense: 190, prevExpense: 100, soFar: { expense: 150, label: "1–10 Nov" }, movers: [{ name: "Food", now: 150, before: 100 }] });
  const over = await loadMoneyDate("2026-11");
  expect(over).toMatchObject({ expense: 1000, prevExpense: 0 });
  expect(over?.soFar).toBeUndefined();
});

it("does the same for the phone app, which asks for the period before", async () => {
  const ask = async (date: string) => (await phoneTotals(new Request(`http://localhost/api?range=month&date=${date}`))).json();
  expect(await ask("2026-11-10")).toEqual({ totals: { income: 0, expense: 100 }, soFar: { income: 0, expense: 150 }, label: "1–10 Nov" });
  expect(await ask("2026-10-10")).toEqual({ totals: { income: 0, expense: 0 }, soFar: null, label: "October" });
});
