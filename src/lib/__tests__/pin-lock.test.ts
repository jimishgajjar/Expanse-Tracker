import { AsyncLocalStorage } from "node:async_hooks";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";
import { createApiSession, getSession, pinOwed } from "../session";
import { setPin, turnOffPin, unlockWithPin } from "../pin-actions";
import { easyPin } from "../pin";
import { GET as check } from "@/app/api/tracker-view/route";

const context = new AsyncLocalStorage<NextRequest>();
const pg = new PGlite();
const database = drizzle(pg, { schema });
vi.mock("../db", () => ({ getDb: async () => database }));
vi.mock("next/headers", () => ({ headers: async () => context.getStore()!.headers, cookies: async () => context.getStore()!.cookies }));

const as = <T>(token: string, run: () => Promise<T>, native = false) =>
  context.run(new NextRequest("http://localhost/", { headers: native ? { Authorization: "Bearer " + token } : { Cookie: "mt_session=" + token } }), run);
const poll = (token: string, query = "") => as(token, async () => (await check(new Request("http://localhost/api/tracker-view" + query))).json());
const age = (column: string, id: string, by: string) => pg.exec(`UPDATE sessions SET ${column} = now()::timestamp - interval '${by}' WHERE id='${id}'`);

beforeAll(() => migrate(database, { migrationsFolder: "./drizzle" }), 60000);
beforeEach(() => pg.exec(`TRUNCATE users CASCADE;
  INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x');
  INSERT INTO sessions(id,user_id,expires_at) VALUES ('a','u',now()+interval '1 day'),('b','u',now()+interval '1 day');`));
afterAll(() => pg.close());

it("changes nothing for people without a PIN", async () => {
  expect((await poll("a", "?tab=new")).viewKey).toBeTruthy();
  expect(await as("a", getSession)).not.toBeNull();
  expect(await as("a", pinOwed)).toBeNull();
});

it("locks other browsers at once, and shows nothing until the PIN is right", async () => {
  expect(await as("a", () => setPin("1234", ""))).toMatchObject({ ok: false });
  expect(await as("a", () => setPin("2580", ""))).toEqual({ ok: true });
  expect((await pg.query<{ pin_hash: string }>("SELECT pin_hash FROM user_pins")).rows[0].pin_hash).not.toContain("2580");
  expect(await as("a", getSession)).not.toBeNull();
  expect(await as("b", getSession)).toBeNull();
  expect(await as("b", pinOwed)).toMatchObject({ email: "u@demo.test" });
  expect(await poll("b", "?active=1")).toEqual({ viewKey: null, locked: true });
  expect(await as("b", () => unlockWithPin("2581"))).toMatchObject({ ok: false, error: expect.stringContaining("4 tries") });
  expect(await as("b", () => unlockWithPin("2580"))).toEqual({ ok: true });
  expect(await as("b", getSession)).not.toBeNull();
});

it("lets the phone app past the PIN, but not a website sign-in sent as if it were the app", async () => {
  expect(await as("a", getSession, true)).not.toBeNull(); // no PIN yet, so older app sign-ins carry on
  const app = await as("a", () => createApiSession("u", null));
  await as("a", () => setPin("2580", ""));
  expect(await as(app, getSession, true)).not.toBeNull();
  expect(await as(app, getSession)).toBeNull(); // the app's token doesn't open the website
  expect(await as("a", getSession)).not.toBeNull();
  expect(await as("a", getSession, true)).toBeNull();
  expect(await as("b", getSession, true)).toBeNull();
  expect(await as("b", () => unlockWithPin("2580"), true)).toEqual({ ok: true });
  expect(await as("b", getSession, true)).toBeNull();
});

it("asks in a new tab and after 15 quiet minutes, but not while the page is in use", async () => {
  await as("a", () => setPin("2580", ""));
  expect((await poll("a", "?tab=new")).viewKey).toBeTruthy(); // entered a moment ago
  await age("pin_ok_at", "a", "1 minute");
  expect((await poll("a")).viewKey).toBeTruthy();
  expect(await poll("a", "?tab=new")).toEqual({ viewKey: null, locked: true });
  expect(await as("a", getSession)).not.toBeNull(); // tabs already open carry on
  expect(await as("a", () => unlockWithPin("2581"))).toMatchObject({ ok: false });
  expect(await as("a", () => unlockWithPin("2580"))).toEqual({ ok: true });
  expect((await poll("a", "?tab=new")).viewKey).toBeTruthy();
  await age("pin_seen_at", "a", "14 minutes");
  await poll("a", "?active=1");
  await age("pin_seen_at", "a", "16 minutes");
  expect(await poll("a", "?active=1")).toEqual({ viewKey: null, locked: true });
  expect(await as("a", getSession)).toBeNull();
});

it("signs out after five wrong tries, even when they arrive together", async () => {
  await as("a", () => setPin("2580", ""));
  const tries = await Promise.all(Array.from({ length: 8 }, (_, i) => as("b", () => unlockWithPin(`111${i}`))));
  expect(tries.every((t) => !t.ok)).toBe(true);
  expect((await pg.query("SELECT id FROM sessions")).rows).toEqual([{ id: "a" }]);
  expect(await as("b", () => unlockWithPin("2580"))).toMatchObject({ ok: false, signedOut: true });
});

it("needs the old PIN to change or remove it, unless the sign-in is recent", async () => {
  await as("a", () => setPin("2580", ""));
  await age("created_at", "a", "1 hour");
  expect(await as("a", () => setPin("7391", ""))).toMatchObject({ ok: false });
  expect(await as("a", () => turnOffPin("0007"))).toMatchObject({ ok: false });
  expect(await as("a", () => setPin("7391", "2580"))).toEqual({ ok: true });
  await age("created_at", "a", "1 minute");
  expect(await as("a", () => turnOffPin(""))).toEqual({ ok: true });
  expect(await as("b", getSession)).not.toBeNull();
});

it("knows the PINs everybody tries first", () => {
  expect(["0000", "1234", "4321", "7890"].every(easyPin)).toBe(true);
  expect(["2580", "1998", "7391"].some(easyPin)).toBe(false);
});
