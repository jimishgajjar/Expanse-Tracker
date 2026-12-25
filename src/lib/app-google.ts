// Google sign-in for the phone app. It runs in the phone's browser through the website, then hands over a
// one-time code. The app proves the code is its own with a secret that only it holds, so the code is
// useless to anyone else who sees it, and no sign-in token is ever put in a link.
import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDb } from "./db";

const MINUTES = 5, TRIES = 6;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const isChallenge = (v: string | null): v is string => !!v && /^[0-9a-f]{64}$/.test(v);

/**
 * Where the phone's browser may hand over: the app itself, or Expo Go loading it from a computer on the
 * same home network while testing. Never a website or another address, which could keep the code.
 */
export function appReturn(value: string | null): string | null {
  if (!value || value.length > 300) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.protocol === "expensetracker:") return value;
  const home = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|127\.0\.0\.1|localhost)$/;
  return url.protocol === "exp:" && home.test(url.hostname) ? value : null;
}

export const withParam = (url: string, name: "code" | "problem", value: string) => `${url}?${new URLSearchParams({ [name]: value })}`;

/** Only the hash of the code is stored, next to the challenge the app sent when it began. */
export async function createAppCode(db: AppDb, userId: string, challenge: string): Promise<string> {
  const code = randomBytes(32).toString("hex");
  await db.execute(sql`DELETE FROM login_challenges WHERE expires_at < now()`);
  await db.execute(sql`INSERT INTO login_challenges(id, user_id, next_path, expires_at)
    VALUES (${`app:${sha(code)}`}, ${userId}, ${`app:${challenge}`}, now() + make_interval(mins => ${MINUTES}))`);
  return code;
}

/** Whose code this is, or null. It stays usable for a few tries, so a two-step code can follow. */
export async function readAppCode(db: AppDb, code: string, verifier: string): Promise<string | null> {
  const res = await db.execute(sql`UPDATE login_challenges SET attempts = attempts + 1
    WHERE id = ${`app:${sha(code)}`} AND next_path = ${`app:${sha(verifier)}`} AND expires_at > now() AND attempts < ${TRIES}
    RETURNING user_id AS id`);
  return (res.rows[0] as { id: string } | undefined)?.id ?? null;
}

/** Use the code up. False when another request already did. */
export async function spendAppCode(db: AppDb, code: string): Promise<boolean> {
  return (await db.execute(sql`DELETE FROM login_challenges WHERE id = ${`app:${sha(code)}`} RETURNING 1`)).rows.length > 0;
}
