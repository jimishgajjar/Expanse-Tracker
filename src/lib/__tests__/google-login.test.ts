import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import { accountForGoogle, readIdToken, type GoogleProfile } from "../google-login";

const client = new PGlite();
const local = drizzle(client);
const db = local as unknown as AppDb;
const T = Date.UTC(2026, 11, 23);
const claims = { iss: "https://accounts.google.com", aud: "app", nonce: "n", exp: T / 1000 + 60, sub: "g1", email: "Me@gmail.com", email_verified: true, name: "Me" };
const token = (over: object = {}) => `h.${Buffer.from(JSON.stringify({ ...claims, ...over })).toString("base64url")}.s`;
const person: GoogleProfile = { id: "g1", email: "me@gmail.com", name: "Me", ownsEmail: true };

beforeAll(async () => { vi.stubEnv("GOOGLE_CLIENT_ID", "app"); await migrate(local, { migrationsFolder: "./drizzle" }); }, 60000);
beforeEach(() => client.exec("TRUNCATE users CASCADE"));
afterAll(async () => { vi.unstubAllEnvs(); await client.close(); });

it("only trusts an answer meant for this app and this sign-in", () => {
  expect(readIdToken(token(), "n", T)).toEqual(person);
  for (const bad of [{ aud: "other" }, { iss: "https://evil.test" }, { nonce: "x" }, { exp: T / 1000 - 1 }, { sub: "" }]) expect(readIdToken(token(bad), "n", T)).toBeNull();
  expect(readIdToken("junk", "n", T)).toBeNull();
  expect(readIdToken(token({ email: "me@outlook.test" }), "n", T)?.ownsEmail).toBe(false);
  expect(readIdToken(token({ email: "me@work.test", hd: "work.test" }), "n", T)?.ownsEmail).toBe(true);
  expect(readIdToken(token({ email_verified: false }), "n", T)?.ownsEmail).toBe(false);
});

it("creates an account with its own tracker once, then signs in to it", async () => {
  const first = await accountForGoogle(db, person);
  expect(first).toMatchObject({ ok: true, created: true });
  expect(await accountForGoogle(db, { ...person, email: "renamed@gmail.com" })).toEqual({ ok: true, userId: first.ok && first.userId, created: false });
  expect((await client.query("SELECT email, email_verified_at IS NOT NULL AS ok FROM users")).rows).toEqual([{ email: "me@gmail.com", ok: true }]);
  expect((await client.query("SELECT role FROM workspace_members")).rows).toEqual([{ role: "owner" }]);
});

it("joins an existing account only when its email was confirmed", async () => {
  await client.exec("INSERT INTO users(id,email,password_hash) VALUES ('u','me@gmail.com','x')");
  expect(await accountForGoogle(db, person)).toEqual({ ok: false, problem: "google-confirm" });
  await client.exec("UPDATE users SET email_verified_at = now()");
  expect(await accountForGoogle(db, { ...person, ownsEmail: false })).toEqual({ ok: false, problem: "google-email" });
  expect(await accountForGoogle(db, person)).toEqual({ ok: true, userId: "u", created: false });
  expect(await accountForGoogle(db, { ...person, id: "g2" })).toEqual({ ok: false, problem: "google-other" });
});
