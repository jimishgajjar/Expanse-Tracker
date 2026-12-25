import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";

const box = vi.hoisted(() => ({ db: null as unknown, live: true, sent: [] as { to: string; subject: string; html: string }[] }));
vi.mock("../db", () => ({ getDb: async () => box.db }));
vi.mock("../base-url", () => ({ requestBaseUrl: async () => "https://app.test" }));
vi.mock("../notify", () => ({ notifyInvitation: async () => undefined }));
vi.mock("../email", () => ({ emailConfigured: () => box.live, sendEmail: async (to: string, subject: string, html: string) => { box.sent.push({ to, subject, html }); return true; } }));
import { appReturn, createAppCode, isChallenge, readAppCode, spendAppCode } from "../app-google";
import { answerChallenge } from "../mfa";
import { verifyLogin, verifyPassword } from "../password";
import { passwordProblem } from "../password-rules";
import { signUp } from "../sign-up";
import { confirmToEnter, confirmWithPassword, verificationEmailFor } from "../verify";
import { createHash } from "node:crypto";

const client = new PGlite();
const local = drizzle(client);
const db = local as unknown as AppDb;
const who = { email: "new@home.test", name: "New", password: "quiet-river-42" };
const user = async () => (await client.query<{ id: string; email: string; name: string; password_hash: string; at: Date | null }>("SELECT id, email, name, password_hash, email_verified_at AS at FROM users")).rows;
const link = (i = box.sent.length - 1) => /verify\?token=([0-9a-f]+)/.exec(box.sent[i].html)![1];

beforeAll(async () => { await migrate(local, { migrationsFolder: "./drizzle" }); box.db = local; }, 60000);
beforeEach(async () => { box.live = true; box.sent = []; await client.exec("TRUNCATE users, rate_limits CASCADE"); });
afterAll(() => client.close());

it("refuses passwords people guess first", () => {
  for (const bad of ["short", "password", "Password2026!", "12345678", "87654321", "aaaaaaaa", "20262026", "qwertyuiop", "Jimmy.home99", "a".repeat(201)]) expect(passwordProblem(bad, "jimmy.home@mail.test"), bad).not.toBeNull();
  for (const good of ["quiet-river-42", "Password for my cat", "k7#mPq2x", "correct horse"]) expect(passwordProblem(good, "me@mail.test"), good).toBeNull();
});

it("opens a new account only with the emailed link and the password chosen", async () => {
  expect(await signUp(db, who)).toEqual({ next: "confirm" });
  const [u] = await user();
  expect(u.at).toBeNull();
  // The right password alone sends a fresh link instead of signing in.
  expect(await confirmToEnter({ ...u, emailVerifiedAt: null })).toContain("Confirm your email");
  expect(box.sent).toHaveLength(2);
  // Looking at the link, as mail scanners do, changes nothing.
  expect(await verificationEmailFor(link())).toBe(who.email);
  expect((await user())[0].at).toBeNull();
  expect(await confirmWithPassword(link(), "not-the-password")).toMatchObject({ ok: false });
  expect((await user())[0].at).toBeNull();
  expect(await confirmWithPassword(link(), who.password)).toEqual({ ok: true, userId: u.id });
  expect((await user())[0].at).not.toBeNull();
  expect(await confirmWithPassword(link(), who.password)).toMatchObject({ ok: false, dead: true });
});

it("answers the same for an address that already has an account, and tells only its owner", async () => {
  await signUp(db, who);
  const [before] = await user();
  // Unconfirmed: the link again, and nobody can swap the password by signing up on top.
  expect(await signUp(db, { ...who, password: "another-one-77" })).toEqual({ next: "confirm" });
  expect(verifyPassword(who.password, (await user())[0].password_hash)).toBe(true);
  await client.exec("UPDATE users SET email_verified_at = now()");
  expect(await signUp(db, { ...who, password: "another-one-77" })).toEqual({ next: "confirm" });
  expect(box.sent.at(-1)!.subject).toContain("already have");
  expect(box.sent.at(-1)!.html).not.toContain("token=");
  expect(await user()).toHaveLength(1);
  expect((await user())[0].password_hash).toBe(before.password_hash);
  // No more than three of these an hour to one inbox.
  await signUp(db, who); await signUp(db, who);
  expect(box.sent).toHaveLength(3);
});

it("goes straight in where no email can be sent", async () => {
  box.live = false;
  expect(await signUp(db, who)).toMatchObject({ next: "enter" });
  expect(await signUp(db, who)).toEqual({ next: "taken" });
  expect(await confirmToEnter({ ...(await user())[0], emailVerifiedAt: null })).toBeNull();
});

it("checks an unknown email like a wrong password", async () => {
  expect(verifyLogin("anything", undefined)).toBe(false);
});

it("hands the phone app a code only it can use, once", async () => {
  await client.exec("INSERT INTO users(id,email,password_hash) VALUES ('u','u@home.test','x')");
  const verifier = "ab".repeat(32), challenge = createHash("sha256").update(verifier).digest("hex");
  expect(isChallenge(challenge)).toBe(true);
  expect(isChallenge("abc")).toBe(false);
  const code = await createAppCode(db, "u", challenge);
  expect((await client.query<{ id: string }>("SELECT id FROM login_challenges")).rows[0].id).not.toContain(code);
  expect(await readAppCode(db, code, "cd".repeat(32))).toBeNull();
  expect(await readAppCode(db, code, verifier)).toBe("u");
  expect(await readAppCode(db, code, verifier)).toBe("u");
  // It is not a way around the website's own code step.
  expect((await answerChallenge(db, code, "123456")).ok).toBe(false);
  expect(await spendAppCode(db, code)).toBe(true);
  expect(await spendAppCode(db, code)).toBe(false);
  expect(await readAppCode(db, code, verifier)).toBeNull();
  const late = await createAppCode(db, "u", challenge);
  await client.exec("UPDATE login_challenges SET expires_at = now() - interval '1 minute'");
  expect(await readAppCode(db, late, verifier)).toBeNull();
  const tried = await createAppCode(db, "u", challenge);
  for (let i = 0; i < 6; i++) expect(await readAppCode(db, tried, verifier)).toBe("u");
  expect(await readAppCode(db, tried, verifier)).toBeNull();
});

it("only hands over to the app itself", () => {
  for (const ok of ["expensetracker://login", "exp://10.0.0.8:8082/--/login", "exp://192.168.1.4:8081/--/login"]) expect(appReturn(ok)).toBe(ok);
  for (const bad of [null, "", "https://evil.test", "javascript:alert(1)", "exp://evil.test/--/login", "exp://u.exp.direct/--/login", "exp://10.0.0.8.evil.test/x", "exp://10.0.0.8@evil.test/x", "expensetracker://login?code=x", "nonsense"]) expect(appReturn(bad)).toBeNull();
});
