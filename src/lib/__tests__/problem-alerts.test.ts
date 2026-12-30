import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";

const mock = vi.hoisted(() => ({ db: null as unknown as AppDb, mail: vi.fn(), recurring: vi.fn(), backup: vi.fn(), sync: vi.fn(), broken: vi.fn(), gmail: true }));
vi.mock("../db", () => ({ getDb: async () => mock.db }));
vi.mock("../email", () => ({ emailConfigured: () => true, sendEmail: mock.mail }));
vi.mock("../queries", () => ({ processAllRecurring: mock.recurring }));
vi.mock("../cron-tasks", () => ({ checkBudgetAlerts: async () => 1, sendCardReminders: async () => 2, sendMonthlyDigests: async () => 3, sendPaydayNotices: async () => 4 }));
vi.mock("../neon-backup", () => ({ runNeonBackup: mock.backup }));
vi.mock("../gmail/google", async (real) => ({ ...(await real<object>()), gmailConfigured: () => mock.gmail }));
vi.mock("../gmail/inbox", () => ({ syncEveryone: mock.sync }));

import { GET } from "@/app/api/cron/recurring/route";
import { GET as health } from "@/app/api/cron/health/route";
import { computerBackupCheck, dailyJobState, reportProblems } from "../problem-alerts";
import { alertBrokenMailboxes, notifyNewEmails } from "../gmail/notices";
import { RECONNECT } from "../gmail/google";

let pg: PGlite;
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 13));
const down = [{ key: "restore-point", label: "Daily database backup", ok: false, detail: "Neon said no" }];
const up = [{ key: "restore-point", label: "Daily database backup", ok: true }];
beforeAll(async () => {
  pg = new PGlite();
  const local = drizzle(pg);
  await migrate(local, { migrationsFolder: "./drizzle" });
  mock.db = local as unknown as AppDb;
}, 60000);
beforeEach(async () => {
  process.env.ALERT_EMAIL = "owner@demo.test";
  delete process.env.CRON_SECRET;
  mock.gmail = true;
  mock.mail.mockReset().mockResolvedValue(true);
  mock.recurring.mockReset().mockResolvedValue(4);
  mock.backup.mockReset().mockResolvedValue({ status: "ok", created: "x", removed: [] });
  mock.sync.mockReset().mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await pg.exec(`TRUNCATE users, workspaces, job_health CASCADE;
    INSERT INTO users(id,email,password_hash,email_verified_at) VALUES ('u','u@demo.test','x',now()),('v','v@demo.test','x',now()),('n','n@demo.test','x',NULL);
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner'),('w','v','member'),('w','n','member');`);
});
afterAll(async () => { vi.restoreAllMocks(); await pg?.close(); });

it("emails once when something breaks, repeats after three days, and says when it is fixed", async () => {
  expect(await reportProblems(mock.db, down, day(1))).toEqual({ problems: 1, emailed: true });
  expect(mock.mail.mock.calls[0].slice(0, 2)).toEqual(["owner@demo.test", "Problem: Daily database backup"]);
  expect(mock.mail.mock.calls[0][2]).toContain("Neon said no");
  for (const n of [2, 3]) expect(await reportProblems(mock.db, down, day(n))).toEqual({ problems: 1, emailed: false });
  expect((await reportProblems(mock.db, down, day(4))).emailed).toBe(true);
  expect((await reportProblems(mock.db, up, day(5))).emailed).toBe(true);
  expect(mock.mail.mock.lastCall![1]).toBe("Working again: Daily database backup");
  expect((await reportProblems(mock.db, up, day(6))).emailed).toBe(false);
  expect(mock.mail).toHaveBeenCalledTimes(3);
});

it("tries again tomorrow when the alert itself could not be sent", async () => {
  mock.mail.mockResolvedValueOnce(false);
  expect((await reportProblems(mock.db, down, day(1))).emailed).toBe(false);
  expect((await reportProblems(mock.db, down, day(2))).emailed).toBe(true);
  delete process.env.ALERT_EMAIL;
  expect(await reportProblems(mock.db, [{ ...down[0], key: "other" }], day(3))).toEqual({ problems: 1, emailed: false });
});

it("notices when the computer backup has stopped, and stays quiet if it was never set up", async () => {
  expect(await computerBackupCheck(mock.db, day(10))).toBeNull();
  await pg.exec("INSERT INTO backup_reports(workspace_id,verified_at,row_count) VALUES('w','2026-12-09 01:00',5)");
  expect((await computerBackupCheck(mock.db, day(10)))!.ok).toBe(true);
  const late = (await computerBackupCheck(mock.db, day(12)))!;
  expect(late.ok).toBe(false);
  expect(late.detail).toContain("2026-12-09");
});

it("knows when the daily job itself never ran", async () => {
  expect(await dailyJobState(mock.db)).toBe("waiting");
  expect((await health()).status).toBe(200);
  await GET(new Request("http://localhost/api/cron/recurring"));
  expect(await (await health()).json()).toEqual({ dailyJob: "ok" });
  await pg.exec("UPDATE job_health SET ok_at = ok_at - interval '28 hours' WHERE key='daily-job'");
  expect((await health()).status).toBe(503);
});

it("carries on after a failed step, reports it without database details, and still makes the restore point", async () => {
  mock.recurring.mockRejectedValue(new Error("secret amount 123.45"));
  mock.sync.mockRejectedValue(new Error("boom"));
  const res = await GET(new Request("http://localhost/api/cron/recurring"));
  expect(res.status).toBe(500);
  expect((await res.json()).failed).toEqual(["recurring", "gmail"]);
  expect(mock.backup).toHaveBeenCalledOnce();
  expect(mock.mail).toHaveBeenCalledOnce();
  expect(mock.mail.mock.calls[0][1]).toBe("2 problems need a look");
  expect(mock.mail.mock.calls[0][2]).not.toContain("123.45");
});

it("reports a normal day, and a failed restore point, without failing the money jobs", async () => {
  mock.backup.mockResolvedValue({ status: "error", error: "Neon API POST /branches returned 403" });
  const res = await GET(new Request("http://localhost/api/cron/recurring"));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, created: 4, digests: 3, budgetAlerts: 1, cardReminders: 2, failed: ["restore-point"] });
  expect(mock.mail.mock.calls[0][2]).toContain("returned 403");
});

it("tells only the member whose Gmail found something, and only if they asked for it", async () => {
  const found = [{ workspace: "w", user: "u", found: 3 }, { workspace: "w", user: "v", found: 0 }];
  expect(await notifyNewEmails(found)).toBe(0);
  await pg.exec("INSERT INTO notification_preferences VALUES ('w','u','emails','email'),('w','v','emails','email')");
  expect(await notifyNewEmails(found)).toBe(1);
  expect(mock.mail.mock.calls.map((c) => c.slice(0, 2))).toEqual([["u@demo.test", "3 new bank emails to review"]]);
});

it("emails a member once about a lost Gmail connection, and about a slow one only after three days", async () => {
  await pg.query(`INSERT INTO gmail_connections(workspace_id,user_id,email,token,synced_at,last_error,created_at) VALUES
    ('w','u','lost@gmail.test','t','2026-12-10','${RECONNECT}','2026-12-01'),
    ('w','v','slow@gmail.test','t','2026-12-10','Gmail did not answer.','2026-12-01'),
    ('w','v','fine@gmail.test','t','2026-12-01',NULL,'2026-12-01'),
    ('w','n','unverified@gmail.test','t','2026-12-01','${RECONNECT}','2026-12-01')`);
  mock.mail.mockResolvedValueOnce(false);
  expect(await alertBrokenMailboxes(mock.db, day(11))).toBe(0); // the send failed, so it is not counted as told
  expect(await alertBrokenMailboxes(mock.db, day(11))).toBe(1);
  expect(mock.mail.mock.lastCall![0]).toBe("u@demo.test");
  expect(await alertBrokenMailboxes(mock.db, day(12))).toBe(0);
  expect(await alertBrokenMailboxes(mock.db, day(14))).toBe(1);
  expect(mock.mail.mock.lastCall![0]).toBe("v@demo.test");
  expect(await alertBrokenMailboxes(mock.db, day(15))).toBe(0);
});
