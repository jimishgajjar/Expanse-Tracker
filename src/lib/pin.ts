import { sql } from "drizzle-orm";
import type { AppDb } from "./db";
import { sessions, userPins } from "./db/schema";
import { hashPassword, verifyPassword } from "./password";

/** With a PIN on, the web app asks for it after this long without any activity. */
export const PIN_IDLE_MINUTES = 15;
export const PIN_TRIES = 5;
/** A tab opened this soon after signing in or entering the PIN isn't asked again. */
const GRACE_SECONDS = 30;
/** Someone who signed in this recently may change a PIN they've forgotten. */
const FRESH_MINUTES = 15;

/** For a query that joins sessions and user_pins: is this session waiting for its PIN? */
export const lockedSql = sql<boolean>`(${userPins.userId} IS NOT NULL AND
  coalesce(${sessions.pinSeenAt} < now()::timestamp - make_interval(mins => ${PIN_IDLE_MINUTES}), true))`;

export const validPin = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4}$/.test(pin);
/** 0000, 1234 and the like are the first ones anybody tries. */
export const easyPin = (pin: string) => /^(\d)\1{3}$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin);

export async function hasPin(db: AppDb, userId: string): Promise<boolean> {
  return (await db.execute(sql`SELECT 1 FROM user_pins WHERE user_id = ${userId}`)).rows.length > 0;
}

/** The person was active: keep this session open. Never reopens one that is already waiting for its PIN. */
export async function keepOpen(db: AppDb, sessionId: string) {
  await db.execute(sql`UPDATE sessions SET pin_seen_at = now() WHERE id = ${sessionId}
    AND pin_seen_at >= now()::timestamp - make_interval(mins => ${PIN_IDLE_MINUTES})`);
}

export async function lockSession(db: AppDb, sessionId: string) {
  await db.execute(sql`UPDATE sessions SET pin_seen_at = NULL, pin_ok_at = NULL WHERE id = ${sessionId}`);
}

/**
 * Should a tab that hasn't been opened before ask for the PIN? Yes, unless it was entered a
 * moment ago. The session itself stays open, so tabs already in use aren't interrupted.
 */
export async function newTabNeedsPin(db: AppDb, userId: string, sessionId: string): Promise<boolean> {
  return (await db.execute(sql`SELECT 1 FROM sessions s JOIN user_pins p ON p.user_id = s.user_id
    WHERE s.id = ${sessionId} AND s.user_id = ${userId}
    AND coalesce(s.pin_ok_at < now()::timestamp - make_interval(secs => ${GRACE_SECONDS}), true)`)).rows.length > 0;
}

export type PinAnswer = { ok: true } | { ok: false; left: number };

/**
 * One try at the PIN. The try is counted before it is checked, so many at once can't get past
 * the limit. After the last wrong one the session is deleted and signing in is needed again.
 */
export async function answerPin(db: AppDb, sessionId: string, pin: string): Promise<PinAnswer> {
  const res = await db.execute(sql`UPDATE sessions s SET pin_tries = pin_tries + 1 FROM user_pins p
    WHERE s.id = ${sessionId} AND s.expires_at > now() AND p.user_id = s.user_id AND s.pin_tries < ${PIN_TRIES}
    RETURNING p.pin_hash AS hash, s.pin_tries AS tries`);
  const row = res.rows[0] as { hash: string; tries: number } | undefined;
  if (row && validPin(pin) && verifyPassword(pin, row.hash)) {
    await db.execute(sql`UPDATE sessions SET pin_tries = 0, pin_ok_at = now(), pin_seen_at = now() WHERE id = ${sessionId}`);
    return { ok: true };
  }
  const left = row ? PIN_TRIES - Number(row.tries) : 0;
  if (left <= 0) await db.execute(sql`DELETE FROM sessions WHERE id = ${sessionId}`);
  return { ok: false, left: Math.max(0, left) };
}

/** Changing or removing a PIN needs the old one, or a sign-in from the last few minutes. */
export async function signedInRecently(db: AppDb, sessionId: string): Promise<boolean> {
  return (await db.execute(sql`SELECT 1 FROM sessions WHERE id = ${sessionId}
    AND created_at > now()::timestamp - make_interval(mins => ${FRESH_MINUTES})`)).rows.length > 0;
}

/** Save the PIN. Other browsers are asked for it straight away; this one stays open. */
export async function savePin(db: AppDb, userId: string, sessionId: string, pin: string) {
  await db.execute(sql`INSERT INTO user_pins(user_id, pin_hash) VALUES (${userId}, ${hashPassword(pin)})
    ON CONFLICT (user_id) DO UPDATE SET pin_hash = excluded.pin_hash, created_at = now()`);
  await db.execute(sql`UPDATE sessions SET pin_tries = 0,
      pin_ok_at = CASE WHEN id = ${sessionId} THEN now()::timestamp END,
      pin_seen_at = CASE WHEN id = ${sessionId} THEN now()::timestamp END
    WHERE user_id = ${userId}`);
}

export async function removePin(db: AppDb, userId: string) {
  await db.execute(sql`DELETE FROM user_pins WHERE user_id = ${userId}`);
}
