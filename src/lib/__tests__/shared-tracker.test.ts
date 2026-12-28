import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";

const box = vi.hoisted(() => ({ db: null as unknown, sent: [] as { to: string; subject: string; html: string }[] }));
vi.mock("../db", () => ({ getDb: async () => box.db }));
vi.mock("../base-url", () => ({ requestBaseUrl: async () => "https://app.test" }));
vi.mock("../email", () => ({ emailConfigured: () => true, sendEmail: async (to: string, subject: string, html: string) => { box.sent.push({ to, subject, html }); return true; } }));
import { sendInviteEmail } from "../invite-email";
import { createUserAndTracker } from "../new-account";
import { sharedToOpen, trackerAtSignIn } from "../shared-tracker";

const client = new PGlite();
const local = drizzle(client);
const db = local as unknown as AppDb;
let me = "", mine = "";
const all = async (user = me) => (await client.query<{ id: string; name: string; ownerId: string }>(
  `SELECT w.id, w.name, w.owner_id AS "ownerId" FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.created_at`, [user])).rows;

beforeAll(async () => { await migrate(local, { migrationsFolder: "./drizzle" }); box.db = local; }, 60000);
beforeEach(async () => {
  box.sent = [];
  await client.exec("TRUNCATE users, rate_limits CASCADE");
  const a = await createUserAndTracker(db, { email: "a@home.test", name: "A", passwordHash: "x", verified: true });
  const b = await createUserAndTracker(db, { email: "b@home.test", name: "B", passwordHash: "x", verified: true });
  me = b!.userId; mine = b!.workspaceId;
  await client.query("UPDATE workspaces SET id='home', name='Family' WHERE id=$1", [a!.workspaceId]).catch(async () => {
    await client.query("INSERT INTO workspaces(id,name,owner_id) VALUES('home','Family',$1)", [a!.userId]);
    await client.query("INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('home',$1,'owner')", [a!.userId]);
  });
});
afterAll(() => client.close());
const share = () => client.query("INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('home',$1,'member')", [me]);

it("opens the shared tracker while the person's own holds nothing they added", async () => {
  expect(await trackerAtSignIn(me, await all())).toBe(mine);
  expect(await sharedToOpen(me, mine, await all())).toBeNull();
  await share();
  expect(await trackerAtSignIn(me, await all())).toBe("home");
  expect(await sharedToOpen(me, mine, await all())).toEqual({ id: "home", name: "Family" });
  // Already looking at the shared one: nothing to point out.
  expect(await sharedToOpen(me, "home", await all())).toBeNull();
  expect(await trackerAtSignIn(me, [])).toBeNull();
});

it.each([
  ["an entry", "INSERT INTO transactions(workspace_id,type,amount,date) VALUES($1,'expense',5,'2026-12-01')"],
  ["an account of their own", "INSERT INTO accounts(id,workspace_id,name,created_at) VALUES('own',$1,'Savings',now()+interval '1 hour')"],
  ["a starting balance", "UPDATE accounts SET initial_balance=10 WHERE workspace_id=$1"],
])("keeps opening the person's own tracker once it has %s", async (_what, change) => {
  await share();
  if (change.startsWith("INSERT INTO transactions")) await client.query(change.replace("(workspace_id", "(id,workspace_id").replace("VALUES(", "VALUES('t',"), [mine]);
  else await client.query(change, [mine]);
  expect(await trackerAtSignIn(me, await all())).toBe(mine);
  // A new share is still pointed out, and an old one isn't.
  expect(await sharedToOpen(me, mine, await all())).toEqual({ id: "home", name: "Family" });
  await client.query("UPDATE workspace_members SET created_at=now()-interval '15 days' WHERE workspace_id='home' AND user_id=$1", [me]);
  expect(await sharedToOpen(me, mine, await all())).toBeNull();
});

it("emails whoever is invited, safely and only a few times a day", async () => {
  const from = { id: "a", name: "A <b>x</b>\nBcc: z", email: "a@home.test" };
  const send = (to: string, hasAccount = false) => sendInviteEmail({ to, from, tracker: "Fam & <i>co</i>", hasAccount });
  expect(await send("new@home.test")).toBe(true);
  expect(box.sent[0]).toMatchObject({ to: "new@home.test" });
  expect(box.sent[0].subject).not.toMatch(/[\r\n]/);
  expect(box.sent[0].html).toContain("https://app.test/signup");
  expect(box.sent[0].html).not.toMatch(/<b>x|<i>co/);
  expect(await send("b@home.test", true)).toBe(true);
  expect(box.sent[1].html).toContain("https://app.test/login");
  await send("new@home.test"); await send("new@home.test");
  expect(await send("new@home.test")).toBe(false);
  expect(box.sent.filter((m) => m.to === "new@home.test")).toHaveLength(3);
  for (let i = 0; i < 20; i++) await send(`p${i}@home.test`);
  expect(box.sent.length).toBe(20);
});
