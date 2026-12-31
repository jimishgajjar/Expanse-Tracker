import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { forecastBalances } from "../balance-forecast";
import { forecastView, monthPlan } from "../planning-view";
import { saveForecastScenario } from "../forecast-scenario";

const db = new PGlite(), user = { workspace: "w", actor: "owner" }, now = new Date("2026-03-01T12:00:00");
const load = (account: string | null = null) => forecastBalances(db, user, { account, horizon: "30", scenario: "base", includeExpectedPay: false }, now);
beforeAll(async () => {
  await migrate(drizzle(db), { migrationsFolder: "./drizzle" });
  await db.exec(`INSERT INTO users(id,email,password_hash) VALUES('owner','o@example.invalid','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES('w','Home','owner');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('w','owner','owner');
    INSERT INTO accounts(id,workspace_id,name,type,initial_balance) VALUES('cash','w','Cash','cash',1000),('card','w','Card','card',-200);
    INSERT INTO recurring(id,workspace_id,account_id,type,amount,note,frequency,next_date) VALUES('rent','w','cash','expense',400,'Rent','monthly','2026-03-10');`);
}, 60000);
afterAll(() => db.close());

describe("forecastView", () => {
  it("carries the website's figures, with a balance for every day", async () => {
    const forecast = await load(), v = forecastView(forecast)!;
    expect(v).toMatchObject({ start: "2026-03-01", end: "2026-03-31", opening: 800, closing: 400, lowest: { amount: 400, date: "2026-03-10" }, hasIncome: false, spare: null });
    expect(v.closing).toBe(Number(forecast.projection!.closing));
    expect(v.series).toHaveLength(31);
    expect([v.series[0], v.series[8], v.series[9], v.series[30]]).toEqual([800, 800, 400, 400]);
    expect(v.days.flatMap((d) => d.events)).toEqual([expect.objectContaining({ label: "Rent", amount: -400 })]);
    expect(v.everyday).toEqual([{ id: "cash", name: "Cash", set: false, daily: 0, buffer: 0, version: 0 }]);
  });
  it("spreads everyday spending over the days and ends on the forecast's own figure", async () => {
    await saveForecastScenario(db, user, { account: "cash", scenario: "base", daily: "10", buffer: "50", version: 0 });
    const v = forecastView(await load())!;
    expect(v.series.slice(0, 3)).toEqual([800, 790, 780]);
    expect(v.series[30]).toBe(v.closing);
    expect(v.closing).toBe(100);
    // The estimate is one total, never mixed in with the bills.
    expect(v.everydayTotal).toBe(300);
    expect(v.days.flatMap((d) => d.events).map((e) => e.label)).toEqual(["Rent"]);
    // 1,000 cash, less 400 rent and 30 days of 10, less the 50 always kept.
    expect(v.spare).toEqual({ amount: 250, reserved: 0, buffer: 50 });
    expect(v.everyday[0]).toMatchObject({ set: true, daily: 10, buffer: 50, version: 1 });
  });
  it("shows a card on its own without a bank and cash line", async () => {
    expect(forecastView(await load("card"))).toMatchObject({ opening: -200, closing: -200, lowestCash: null, everyday: [], spare: null });
  });
});

describe("monthPlan", () => {
  const limit = (name: string, budget: number, spent: number) => ({ categoryId: name, name, icon: "tag", color: "#000000", budget, spent });
  it("adds up what is left and spreads it over the days that remain, today included", () => {
    const p = monthPlan("2026-12", "2026-12-30", [limit("Food", 300, 250.1), limit("Fun", 50, 60)], 12.345, []);
    expect(p).toMatchObject({ isCurrent: true, limit: 350, spent: 310.1, left: 39.9, daysLeft: 2, perDay: 19.95, other: 12.35 });
  });
  it("gives no daily amount once over the limits, or for a month that has ended", () => {
    expect(monthPlan("2026-12", "2026-12-30", [limit("Fun", 50, 60)], 0, [])).toMatchObject({ left: -10, perDay: null });
    expect(monthPlan("2026-11", "2026-12-30", [limit("Fun", 50, 20)], 0, [])).toMatchObject({ isCurrent: false, daysLeft: null, perDay: null, left: 30 });
  });
});
