import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import { answerChallenge, beginEnrolment, checkSecondFactor, confirmEnrolment, createChallenge, mfaState, needsSecondFactor } from "../mfa";
import { endSessions, listSessions, recordDevice, sessionHandle } from "../devices";
import { stepAt, totpCode } from "../totp";

let client: PGlite, db: AppDb;
beforeAll(async () => {
  client = new PGlite();
  const local = drizzle(client);
  await migrate(local, { migrationsFolder: "./drizzle" });
  db = local as unknown as AppDb;
}, 60000);
beforeEach(async () => {
  await client.exec(`TRUNCATE users CASCADE;
    INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x'),('v','v@demo.test','x');`);
});
afterAll(async () => { await client?.close(); });

const T0 = Date.UTC(2026, 10, 28, 12, 0, 0);
async function enrol(at = T0) {
  const start = await beginEnrolment(db, "u", "u@demo.test");
  if (!start.ok) throw new Error(start.error);
  const done = await confirmEnrolment(db, "u", totpCode(start.secret, stepAt(at)), at);
  if (!done.ok) throw new Error(done.error);
  return { secret: start.secret, codes: done.recoveryCodes };
}

it("stays off until the app proves it has the right secret", async () => {
  expect(await needsSecondFactor(db, "u")).toBe(false);
  const start = await beginEnrolment(db, "u", "u@demo.test");
  expect(start.ok && start.uri).toMatch(/^otpauth:\/\/totp\//);
  expect((await confirmEnrolment(db, "u", "000000", T0)).ok).toBe(false);
  expect(await needsSecondFactor(db, "u")).toBe(false);
  // The stored secret is sealed, not the plain key.
  const stored = (await client.query<{ secret: string }>("SELECT secret FROM user_mfa")).rows[0].secret;
  expect(start.ok && stored.includes(start.secret)).toBe(false);
});

it("signs in with a fresh code once, and refuses the same code again", async () => {
  const { secret } = await enrol();
  expect(await mfaState(db, "u")).toEqual({ enabled: true, recoveryLeft: 8 });
  const later = T0 + 90_000;
  const code = totpCode(secret, stepAt(later));
  const id = await createChallenge(db, "u", "/?tab=transactions");
  expect(await answerChallenge(db, id, code, later)).toEqual({ ok: true, userId: "u", nextPath: "/?tab=transactions", usedRecovery: false });
  // Challenge is consumed, and the code cannot be replayed through another challenge.
  expect((await answerChallenge(db, id, code, later)).ok).toBe(false);
  const again = await createChallenge(db, "u", "/");
  expect((await answerChallenge(db, again, code, later)).ok).toBe(false);
});

it("accepts each recovery code exactly once", async () => {
  const { codes } = await enrol();
  expect(await checkSecondFactor(db, "u", codes[0].toUpperCase())).toBe("recovery");
  expect(await checkSecondFactor(db, "u", codes[0])).toBeNull();
  expect((await mfaState(db, "u")).recoveryLeft).toBe(7);
});

it("still takes a recovery code when the server's key was lost or replaced", async () => {
  const { secret, codes } = await enrol();
  vi.stubEnv("MFA_ENCRYPTION_KEY", "a different key");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const later = T0 + 90_000;
    expect(await checkSecondFactor(db, "u", totpCode(secret, stepAt(later)), later)).toBeNull();
    expect(await checkSecondFactor(db, "u", codes[0], later)).toBe("recovery");
  } finally { vi.unstubAllEnvs(); log.mockRestore(); }
});

it("ends the attempt after five wrong codes", async () => {
  await enrol();
  const id = await createChallenge(db, "u", "/");
  for (let i = 0; i < 4; i++) expect(await answerChallenge(db, id, "111111", T0 + 120_000)).toMatchObject({ ok: false });
  const last = await answerChallenge(db, id, "111111", T0 + 120_000);
  expect(last).toMatchObject({ ok: false, restart: true });
  expect((await client.query("SELECT 1 FROM login_challenges")).rows).toHaveLength(0);
});

it("notices a new device only when someone has signed in elsewhere before", async () => {
  expect(await recordDevice(db, "u", "laptop", "Mozilla/5.0 (Windows NT 10.0) Chrome/130")).toBe(false);
  expect(await recordDevice(db, "u", "laptop", "Mozilla/5.0 (Windows NT 10.0) Chrome/131")).toBe(false);
  expect(await recordDevice(db, "u", "phone", "Mozilla/5.0 (iPhone) Safari/605")).toBe(true);
});

it("lists sessions without exposing tokens and signs out the others", async () => {
  await client.exec(`INSERT INTO sessions(id,user_id,expires_at,user_agent) VALUES
    ('tok-a','u',now()+interval '1 day','Mozilla/5.0 (Windows NT 10.0) Chrome/130'),
    ('tok-b','u',now()+interval '1 day','Mozilla/5.0 (iPhone) Safari/605'),
    ('tok-c','u',now()+interval '1 day',NULL),
    ('tok-v','v',now()+interval '1 day','')`);
  const list = await listSessions(db, "u", "tok-a");
  expect(list).toHaveLength(3);
  expect(JSON.stringify(list)).not.toContain("tok-");
  expect(list.find((s) => s.current)?.label).toBe("Chrome on Windows");
  expect(await endSessions(db, "u", "tok-a", sessionHandle("tok-b"))).toBe(1);
  expect(await endSessions(db, "u", "tok-a", sessionHandle("tok-a"))).toBe(0); // never the current one
  expect(await endSessions(db, "u", "tok-a", "unrecorded")).toBe(1); // tok-c had no device recorded
  expect(await endSessions(db, "u", "tok-a", "others")).toBe(0);
  expect((await client.query("SELECT id FROM sessions ORDER BY id")).rows).toEqual([{ id: "tok-a" }, { id: "tok-v" }]);
});
