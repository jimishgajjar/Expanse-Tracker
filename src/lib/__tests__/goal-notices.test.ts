import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";

const mock = vi.hoisted(() => ({ db: null as unknown, pg: null as unknown, mail: vi.fn(), push: vi.fn() }));
vi.mock("../db", () => ({ getDb: async () => mock.db }));
vi.mock("../household-db", () => ({ getPlanningDb: async () => mock.pg }));
vi.mock("../merchant-rule-feature", () => ({ merchantRulesEnabled: () => true }));
vi.mock("../email", () => ({ emailConfigured: () => true, sendEmail: mock.mail }));
vi.mock("../push", () => ({ sendPushToSub: mock.push, pushConfigured: () => true }));

import { sendMonthlyDigests, sendPaydayNotices } from "../cron-tasks";
import { claimPaydayNotices, whereToCut } from "../goal-notices";
import { reserveCash } from "../monthly-planning";

const pg = new PGlite(), owner = { workspace: "w", actor: "a" };
const noon = (day: string) => new Date(day + "T17:00:00Z");
const mailTo = () => mock.mail.mock.calls.map((c) => c[0]);

beforeAll(async () => {
  const db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  mock.db = db; mock.pg = pg;
  await pg.exec(`INSERT INTO users(id,email,password_hash,email_verified_at) SELECT who,who||'@example.test','x',now() FROM unnest(ARRAY['a','b','c']) who;
    INSERT INTO workspaces(id,name,owner_id) VALUES('w','Home','a'),('quiet','Quiet','c');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('w','a','owner'),('w','b','member'),('quiet','c','owner');
    INSERT INTO push_subscriptions(id,user_id,endpoint,p256dh,auth) VALUES('d','b','device-b','web','x');
    INSERT INTO app_settings(workspace_id,timezone,currency_code) VALUES('w','America/Toronto','USD');
    INSERT INTO accounts(id,workspace_id,name,type) SELECT w||'-bank',w,'Bank','bank' FROM unnest(ARRAY['w','quiet']) w;
    INSERT INTO categories(id,workspace_id,name,kind) VALUES('w-pay','w','Salary','income'),('quiet-pay','quiet','Salary','income'),('food','w','Food & fun','expense');
    INSERT INTO budgets(id,workspace_id,category_id,amount) VALUES('b','w','food',100);
    INSERT INTO goals(id,workspace_id,name,target_amount,deadline) SELECT w||'-goal',w,'House',50000,'2027-12-20' FROM unnest(ARRAY['w','quiet']) w;
    INSERT INTO transactions(id,workspace_id,account_id,category_id,date,type,amount)
      SELECT w||d,w,w||'-bank',w||'-pay',d::date,'income',1000 FROM unnest(ARRAY['w','quiet']) w, unnest(ARRAY['2026-11-06','2026-11-20','2026-12-04','2026-12-18']) d;
    INSERT INTO transactions(id,workspace_id,account_id,category_id,date,type,amount,note) VALUES('meal','w','w-bank','food','2026-12-10','expense',160,'Dinner'),('nov','w','w-bank','food','2026-11-10','expense',90,'Lunch');`);
}, 60000);
beforeEach(async () => {
  mock.mail.mockReset().mockResolvedValue(true); mock.push.mockReset().mockResolvedValue({ ok: true, gone: false });
  await pg.exec("DELETE FROM notification_preferences; DELETE FROM user_preferences; DELETE FROM goal_reservations;");
});
afterAll(() => pg.close());

describe("payday notices", () => {
  const want = (channel = "email", who = "a") => pg.query("INSERT INTO notification_preferences(workspace_id,user_id,topic,channel) VALUES('w',$1,'payday',$2)", [who, channel]);

  it("tells only people who asked, once per pay, even when the job runs twice", async () => {
    expect(await sendPaydayNotices(noon("2026-12-19"))).toBe(0);
    await want(); await want("push", "b");
    expect((await Promise.all([sendPaydayNotices(noon("2026-12-19")), sendPaydayNotices(noon("2026-12-19"))])).sort()).toEqual([0, 1]);
    expect(mailTo()).toEqual(["a@example.test"]);
    const [, title, html] = mock.mail.mock.calls[0];
    expect(title).toBe("Pay arrived: set some aside for House?");
    expect(html).toContain("$1,000.00");
    // The lock screen shows no amounts, account or goal names.
    expect(JSON.stringify(mock.push.mock.calls[0][1])).not.toMatch(/House|1,000|Bank/);
    expect(mock.push.mock.calls[0][1]).toMatchObject({ title: "Pay arrived: set some aside for your goal", url: "/?tab=goals" });
    expect(await sendPaydayNotices(noon("2026-12-20"))).toBe(0);
    await pg.exec("INSERT INTO transactions(id,workspace_id,account_id,category_id,date,type,amount) VALUES('next','w','w-bank','w-pay','2027-01-01','income',1000)");
    expect(await sendPaydayNotices(noon("2027-01-02"))).toBe(1);
    await pg.exec("DELETE FROM transactions WHERE id='next'");
  });
  it("stays quiet when money was already set aside or the pay is old", async () => {
    await want();
    expect(await sendPaydayNotices(noon("2027-01-05"))).toBe(0);
    await reserveCash(pg, owner, { id: crypto.randomUUID(), account: "w-bank", goal: "w-goal", amount: "50.00", release: false }, "2026-12-19");
    await pg.exec("UPDATE goal_reservations SET created_at='2026-12-19'");
    expect(await sendPaydayNotices(noon("2026-12-19"))).toBe(0);
    expect(mock.mail).not.toHaveBeenCalled();
  });
  it("keeps going when one tracker can't be read", async () => {
    await want();
    await pg.exec("INSERT INTO notification_preferences(workspace_id,user_id,topic,channel) VALUES('quiet','c','payday','email'); UPDATE workspaces SET owner_id='b' WHERE id='quiet'");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { notices, failed } = await claimPaydayNotices(pg, noon("2026-12-19"));
    expect(notices.map((n) => n.workspace)).toEqual(["w"]);
    expect(failed).toBe(1);
    log.mockRestore();
    await pg.exec("UPDATE workspaces SET owner_id='c' WHERE id='quiet'");
  });
});

describe("goal progress in the monthly email", () => {
  it("shows what was set aside, how far each goal is and where to cut", async () => {
    await pg.exec("INSERT INTO notification_preferences(workspace_id,user_id,topic,channel) VALUES('w','a','monthly','email')");
    await reserveCash(pg, owner, { id: crypto.randomUUID(), account: "w-bank", goal: "w-goal", amount: "500.00", release: false }, "2026-12-19");
    await pg.exec("UPDATE goal_reservations SET created_at='2026-12-31 20:00'");
    expect(await sendMonthlyDigests(noon("2027-01-01"))).toBe(1);
    const html = mock.mail.mock.calls[0][2];
    for (const text of ["Set aside for goals", "$500.00 of $50,000.00 (1%)", "a month short for 20 Dec 2027", "Food &amp; fun, $60.00 over its limit"]) expect(html).toContain(text);
  });
  it("names the biggest overspend first, then the biggest rise, or nothing", () => {
    const m = (o: Record<string, number>) => new Map(Object.entries(o)), money = (n: number) => `$${n}`, name = (id: string) => id;
    expect(whereToCut(m({ a: 120, b: 300 }), m({ b: 10 }), m({ a: 100 }), name, money)).toBe("a, $20 over its limit");
    expect(whereToCut(m({ a: 90, b: 300, yearly: 900 }), m({ a: 50, b: 100 }), m({ a: 100 }), name, money)).toBe("b, $200 more than the month before");
    expect(whereToCut(m({ a: 50 }), m({ a: 50 }), m({ a: 100 }), name, money)).toBeNull();
  });
});
