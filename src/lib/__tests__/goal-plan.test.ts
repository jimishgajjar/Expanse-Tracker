import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { goalPlan } from "../goal-plan";
import { reserveCash } from "../monthly-planning";
import { goalPaces, paydaySteps, regularPay, type PayRow } from "../goal-pace";

const pay = (dates: string[], amount: number | number[] = 1000, account = "a", category = "salary"): PayRow[] =>
  dates.map((date, i) => ({ id: `${account}-${date}`, account, accountName: account, category, date, amount: Array.isArray(amount) ? amount[i] : amount }));
const biweekly = ["2026-11-06", "2026-11-20", "2026-12-04", "2026-12-18"];
const today = "2026-12-20";

describe("regularPay", () => {
  it("finds biweekly, weekly and monthly pay and its monthly value", () => {
    expect(regularPay(pay(biweekly), today)[0]).toMatchObject({ everyDays: 14, perMonth: 2174.11, last: { date: "2026-12-18" } });
    expect(regularPay(pay(["2026-12-04", "2026-12-11", "2026-12-18"]), today)[0].everyDays).toBe(7);
    expect(regularPay(pay(["2026-10-01", "2026-11-01", "2026-12-01"]), today)[0].perMonth).toBe(1000);
  });
  it("copes with entries dated a few days off", () => {
    expect(regularPay(pay(["2026-10-02", "2026-10-09", "2026-10-31", "2026-11-06", "2026-11-26", "2026-12-10"]), today)[0].everyDays).toBe(14);
  });
  it("leaves out small irregular income, stopped pay, too little history and future entries", () => {
    expect(regularPay(pay(["2026-11-24", "2026-12-15", "2026-12-19"], [14, 12, 31]), today)).toEqual([]);
    expect(regularPay(pay(["2026-08-07", "2026-08-21", "2026-09-04"]), today)).toEqual([]);
    expect(regularPay(pay(["2026-12-04", "2026-12-18"]), today)).toEqual([]);
    expect(regularPay(pay(["2026-12-04", "2026-12-18", "2027-01-01"]), today)).toEqual([]);
  });
});

describe("goalPaces", () => {
  const goal = { id: "g", name: "G", target: 2200, saved: 1000, deadline: "2027-12-20" };
  it("says on track, short, late, done, undated or unknown", () => {
    expect(goalPaces([goal], today, 150)[0]).toMatchObject({ status: "on", short: 0, monthly: 100.07 });
    expect(goalPaces([goal], today, 40)[0]).toMatchObject({ status: "short", short: 60.07 });
    expect(goalPaces([goal], today, -500)[0].short).toBe(100.07);
    expect(goalPaces([goal], today, null)[0].status).toBe("unknown");
    expect(goalPaces([{ ...goal, deadline: today }], today, 150)[0].status).toBe("late");
    expect(goalPaces([{ ...goal, saved: 2500 }], today, 150)[0]).toMatchObject({ status: "done", gap: 0 });
    expect(goalPaces([{ ...goal, deadline: null }], today, 150)[0].status).toBe("undated");
  });
  it("doesn't promise the same spare money to two goals", () => {
    const [later, sooner] = goalPaces([{ ...goal, id: "later", deadline: "2028-12-20" }, { ...goal, id: "sooner" }], today, 120);
    expect(sooner.status).toBe("on");
    expect(later).toMatchObject({ goal: "later", status: "short" });
  });
});

describe("paydaySteps", () => {
  const goal = { id: "g", name: "G", target: 1000, saved: 0, deadline: "2027-02-12" };
  const accounts = [{ id: "a", free: 5000, lastSetAside: null as string | null }];
  const steps = (over: Partial<(typeof accounts)[0]> = {}, day = today, g: typeof goal = goal) => paydaySteps(regularPay(pay(biweekly), day), [g], day, [{ ...accounts[0], ...over }]);
  it("splits what is left over this pay and the four still to come", () => {
    expect(steps()).toEqual([expect.objectContaining({ pay: "a-2026-12-18", suggested: 200, goal: "g", free: 5000 })]);
  });
  it("stops once money was set aside, and after the window", () => {
    expect(steps({ lastSetAside: "2026-12-18" })).toEqual([]);
    expect(steps({ lastSetAside: "2026-12-17" })).toHaveLength(1);
    expect(steps({}, "2026-12-28")).toHaveLength(1);
    expect(steps({}, "2026-12-29")).toEqual([]);
  });
  it("never suggests more than the pay, than is free, or more than the goal needs", () => {
    expect(steps({}, today, { ...goal, target: 90000 })[0]).toMatchObject({ suggested: 1000 });
    expect(steps({ free: 120.5 })[0].suggested).toBe(120.5);
    expect(steps({ free: 0 })).toEqual([]);
    expect(steps({}, today, { ...goal, target: 1.5 })[0].suggested).toBe(1);
    expect(steps({}, today, { ...goal, saved: 1000 })).toEqual([]);
  });
});

describe("goalPlan", () => {
  const db = new PGlite(), owner = { workspace: "w", actor: "owner" };
  beforeAll(async () => {
    await migrate(drizzle(db), { migrationsFolder: "./drizzle" });
    await db.exec(`INSERT INTO users(id,email,password_hash) VALUES('owner','o@example.invalid','x'),('viewer','v@example.invalid','x'),('out','x@example.invalid','x');
      INSERT INTO workspaces(id,name,owner_id) VALUES('w','Home','owner'),('other','Other','out');
      INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('w','owner','owner'),('w','viewer','viewer'),('other','out','owner');
      INSERT INTO accounts(id,workspace_id,name,type) VALUES('bank','w','Bank','bank'),('card','w','Card','card'),('theirs','other','Theirs','bank');
      INSERT INTO categories(id,workspace_id,name,kind) VALUES('salary','w','Salary','income'),('food','w','Food','expense');
      INSERT INTO goals(id,workspace_id,name,target_amount,deadline) VALUES('g','w','House',10000,'2027-12-20'),('hidden','other','Hidden',5,'2027-12-20');
      INSERT INTO transactions(id,workspace_id,account_id,category_id,date,type,amount) VALUES
        ${biweekly.map((d) => `('p${d}','w','bank','salary','${d}','income',1000)`).join(",")},
        ('nov','w','bank','food','2026-11-10','expense',900),('oct','w','bank','food','2026-10-10','expense',500),('dec','w','bank','food','2026-12-10','expense',9);`);
  }, 60000);
  afterAll(() => db.close());

  it("uses average spending of full months until there are enough limits", async () => {
    const plan = await goalPlan(db, owner, today);
    expect(plan.basis).toMatchObject({ from: "average", spending: 700, pay: 2174.11 });
    expect(plan.paces).toEqual([expect.objectContaining({ goal: "g", status: "on" })]);
    expect(plan.accounts.map((a) => a.id)).toEqual(["bank"]);
    await db.exec(`INSERT INTO categories(id,workspace_id,name,kind) SELECT 'c'||n,'w','C'||n,'expense' FROM generate_series(1,5) n;
      INSERT INTO budgets(id,workspace_id,category_id,amount) SELECT 'b'||n,'w','c'||n,400 FROM generate_series(1,5) n;`);
    const limited = await goalPlan(db, owner, today);
    expect(limited.basis).toMatchObject({ from: "limits", spending: 2000 });
    expect(limited.paces[0].status).toBe("short");
  });
  it("asks once per pay and counts what was set aside", async () => {
    const [step] = (await goalPlan(db, owner, today)).steps;
    expect(step).toMatchObject({ account: "bank", goal: "g", received: 1000 });
    await reserveCash(db, owner, { id: crypto.randomUUID(), account: "bank", goal: "g", amount: step.suggested.toFixed(2), release: false }, today);
    await db.exec("UPDATE goal_reservations SET created_at='2026-12-20'");
    const after = await goalPlan(db, owner, today);
    expect(after.steps).toEqual([]);
    expect(after.held).toEqual([{ goal: "g", account: "bank", amount: step.suggested }]);
    expect(after.paces[0].gap).toBe(10000 - step.suggested);
  });
  it("lets viewers look but not act, and keeps other trackers out", async () => {
    await db.exec("DELETE FROM goal_reservations");
    const seen = await goalPlan(db, { workspace: "w", actor: "viewer" }, today);
    expect(seen).toMatchObject({ canEdit: false, steps: [] });
    expect(seen.paces).toHaveLength(1);
    await expect(goalPlan(db, { workspace: "w", actor: "out" }, today)).rejects.toThrow("Access");
  });
});
