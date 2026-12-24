import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDb } from "./db";
import {
  hashRecoveryCode, newRecoveryCodes, newTotpSecret, openSecret, otpauthUri, sealSecret, verifyTotp,
} from "./totp";

const CHALLENGE_MINUTES = 10;
const MAX_ATTEMPTS = 5;

type MfaRow = { secret: string; enabled: boolean; lastStep: number; recoveryLeft: number };

async function row(db: AppDb, userId: string): Promise<MfaRow | null> {
  const res = await db.execute(sql`SELECT secret, enabled_at IS NOT NULL AS enabled, last_step::float8 AS "lastStep",
      jsonb_array_length(recovery_hashes)::int AS "recoveryLeft"
    FROM user_mfa WHERE user_id = ${userId}`);
  const r = res.rows[0] as MfaRow | undefined;
  return r ? { ...r, lastStep: Number(r.lastStep), recoveryLeft: Number(r.recoveryLeft) } : null;
}

export async function mfaState(db: AppDb, userId: string) {
  const r = await row(db, userId);
  return { enabled: !!r?.enabled, recoveryLeft: r?.enabled ? r.recoveryLeft : 0 };
}

/** Start (or restart) setup. Leaves an already-enabled second step untouched. */
export async function beginEnrolment(db: AppDb, userId: string, account: string) {
  const current = await row(db, userId);
  if (current?.enabled) return { ok: false as const, error: "Two-step sign-in is already on." };
  const secret = newTotpSecret();
  await db.execute(sql`INSERT INTO user_mfa(user_id, secret) VALUES (${userId}, ${sealSecret(secret)})
    ON CONFLICT (user_id) DO UPDATE SET secret = excluded.secret, enabled_at = NULL, last_step = 0, recovery_hashes = '[]'`);
  return { ok: true as const, secret, uri: otpauthUri(secret, account) };
}

/** Turn it on once the person proves their app shows the right code. Returns recovery codes once. */
export async function confirmEnrolment(db: AppDb, userId: string, code: string, now = Date.now()) {
  const current = await row(db, userId);
  if (!current || current.enabled) return { ok: false as const, error: "Start setup again." };
  const step = verifyTotp(openSecret(current.secret), code, now);
  if (step === null) return { ok: false as const, error: "That code didn't match. Check the time on your phone and try the newest code." };
  const codes = newRecoveryCodes();
  const res = await db.execute(sql`UPDATE user_mfa SET enabled_at = now(), last_step = ${step},
      recovery_hashes = ${JSON.stringify(codes.map(hashRecoveryCode))}::jsonb
    WHERE user_id = ${userId} AND enabled_at IS NULL RETURNING 1`);
  if (!res.rows.length) return { ok: false as const, error: "Start setup again." };
  return { ok: true as const, recoveryCodes: codes };
}

export async function disableMfa(db: AppDb, userId: string) {
  await db.execute(sql`DELETE FROM user_mfa WHERE user_id = ${userId}`);
}

function matchingStep(row: MfaRow, code: string, now: number): number | null {
  try {
    return verifyTotp(openSecret(row.secret), code, now, row.lastStep);
  } catch (error) {
    // The server's key is missing or was replaced. Recovery codes don't need it, so they still work.
    console.error("Two-step codes can't be checked", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Check a sign-in code or a recovery code. Each update only succeeds once, so the same
 * code cannot be used twice even by two requests at the same moment.
 */
export async function checkSecondFactor(db: AppDb, userId: string, code: string, now = Date.now()): Promise<"code" | "recovery" | null> {
  const current = await row(db, userId);
  if (!current?.enabled) return null;
  const step = matchingStep(current, code, now);
  if (step !== null) {
    const used = await db.execute(sql`UPDATE user_mfa SET last_step = ${step} WHERE user_id = ${userId} AND last_step < ${step} RETURNING 1`);
    return used.rows.length ? "code" : null;
  }
  const hash = hashRecoveryCode(code);
  const used = await db.execute(sql`UPDATE user_mfa SET recovery_hashes = recovery_hashes - ${hash}
    WHERE user_id = ${userId} AND recovery_hashes ? ${hash} RETURNING 1`);
  return used.rows.length ? "recovery" : null;
}

export async function needsSecondFactor(db: AppDb, userId: string): Promise<boolean> {
  try {
    return (await mfaState(db, userId)).enabled;
  } catch {
    // Before migration 0035 there is no user_mfa table: nobody has turned it on yet.
    return false;
  }
}

export async function createChallenge(db: AppDb, userId: string, nextPath: string): Promise<string> {
  const id = randomBytes(32).toString("hex");
  await db.execute(sql`DELETE FROM login_challenges WHERE expires_at < now()`);
  await db.execute(sql`INSERT INTO login_challenges(id, user_id, next_path, expires_at)
    VALUES (${id}, ${userId}, ${nextPath}, now() + make_interval(mins => ${CHALLENGE_MINUTES}))`);
  return id;
}

export type ChallengeResult =
  | { ok: true; userId: string; nextPath: string; usedRecovery: boolean }
  | { ok: false; error: string; restart?: boolean };

/** One attempt at the code step of sign-in. Five wrong codes end the attempt. */
export async function answerChallenge(db: AppDb, id: string, code: string, now = Date.now()): Promise<ChallengeResult> {
  const res = await db.execute(sql`UPDATE login_challenges SET attempts = attempts + 1
    WHERE id = ${id} AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}
    RETURNING user_id AS "userId", next_path AS "nextPath", attempts`);
  const c = res.rows[0] as { userId: string; nextPath: string; attempts: number } | undefined;
  if (!c) return { ok: false, error: "This sign-in has expired. Enter your password again.", restart: true };
  const kind = await checkSecondFactor(db, c.userId, code, now);
  if (!kind) {
    const left = MAX_ATTEMPTS - Number(c.attempts);
    if (left <= 0) {
      await db.execute(sql`DELETE FROM login_challenges WHERE id = ${id}`);
      return { ok: false, error: "Too many wrong codes. Enter your password again.", restart: true };
    }
    return { ok: false, error: `That code didn't work. ${left} ${left === 1 ? "try" : "tries"} left.` };
  }
  await db.execute(sql`DELETE FROM login_challenges WHERE id = ${id}`);
  return { ok: true, userId: c.userId, nextPath: c.nextPath, usedRecovery: kind === "recovery" };
}
