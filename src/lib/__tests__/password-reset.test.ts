import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import * as schema from "../db/schema";
import { beginEnrolment, confirmEnrolment } from "../mfa";
import { resetPassword } from "../reset";
import { stepAt, totpCode } from "../totp";

const pg = new PGlite();
const database = drizzle(pg, { schema });
const db = database as unknown as AppDb;
const jar = new Map<string, string>();
vi.mock("../db", () => ({ getDb: async () => database }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined), set: (k: string, v: string) => jar.set(k, v), delete: (k: string) => jar.delete(k) }),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error("to " + path); } }));

beforeAll(() => migrate(database, { migrationsFolder: "./drizzle" }), 60000);
beforeEach(async () => {
  jar.clear();
  await pg.exec(`TRUNCATE users CASCADE;
    INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Mine','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner');
    INSERT INTO password_resets(id,user_id,expires_at) VALUES ('link','u',now()+interval '1 hour');`);
});
afterAll(() => pg.close());

const reset = () => {
  const form = new FormData();
  for (const [k, v] of [["token", "link"], ["password", "new-password"], ["confirm", "new-password"]]) form.set(k, v);
  return resetPassword(undefined, form);
};
const sessions = async () => (await pg.query("SELECT workspace_id FROM sessions")).rows;

it("signs in after a reset when two-step sign-in is off", async () => {
  await expect(reset()).rejects.toThrow("to /");
  expect(await sessions()).toEqual([{ workspace_id: "w" }]);
});

it("still asks for the code after a reset when two-step sign-in is on", async () => {
  const start = await beginEnrolment(db, "u", "u@demo.test");
  if (!start.ok) throw new Error(start.error);
  expect((await confirmEnrolment(db, "u", totpCode(start.secret, stepAt(Date.now())))).ok).toBe(true);
  await expect(reset()).rejects.toThrow("to /login/verify");
  expect(await sessions()).toEqual([]);
});
