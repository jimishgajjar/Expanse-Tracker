import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDb } from "./db";

export const DEVICE_COOKIE = "et_device";

export function newDeviceId(): string {
  return randomBytes(18).toString("base64url");
}
/** Apps without a device cookie are told apart by what they report about themselves. */
export function deviceIdForAgent(userAgent: string): string {
  return "app-" + createHash("sha256").update(userAgent || "unknown").digest("base64url").slice(0, 22);
}
/** A public handle for a session: the session id is a sign-in token and never leaves the server. */
export function sessionHandle(sessionId: string): string {
  return createHash("sha256").update(`session-handle:${sessionId}`).digest("hex").slice(0, 20);
}

/** "Chrome on Windows", "Safari on iPhone", "Expense Tracker app on Android"… */
export function describeAgent(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s) return "Unknown device";
  const os = /iPhone/.test(s) ? "iPhone" : /iPad/.test(s) ? "iPad" : /Android/.test(s) ? "Android"
    : /Windows/.test(s) ? "Windows" : /Mac OS X|Macintosh/.test(s) ? "Mac" : /Linux/.test(s) ? "Linux" : "";
  const app = /Expo|okhttp|CFNetwork|Darwin|ExpenseTracker/i.test(s) && !/Mozilla/.test(s) ? "Expense Tracker app"
    : /Edg\//.test(s) ? "Edge" : /OPR\//.test(s) ? "Opera" : /Firefox\//.test(s) ? "Firefox"
    : /Chrome\//.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "Browser";
  return os ? `${app} on ${os}` : app;
}

/**
 * Record that this device signed in. Returns true when it is a new device for someone who
 * has signed in elsewhere before, which is when a heads-up email is worth sending.
 */
export async function recordDevice(db: AppDb, userId: string, deviceId: string, userAgent: string): Promise<boolean> {
  const res = await db.execute(sql`
    WITH before AS (SELECT count(*)::int AS n, bool_or(device_id = ${deviceId}) AS known FROM user_devices WHERE user_id = ${userId}),
    up AS (
      INSERT INTO user_devices(user_id, device_id, user_agent) VALUES (${userId}, ${deviceId}, ${userAgent.slice(0, 400)})
      ON CONFLICT (user_id, device_id) DO UPDATE SET last_seen = now(), user_agent = excluded.user_agent RETURNING 1)
    SELECT n, coalesce(known, false) AS known, (SELECT count(*) FROM up)::int AS written FROM before`);
  const r = res.rows[0] as { n: number; known: boolean } | undefined;
  return !!r && Number(r.n) > 0 && !r.known;
}

export type DeviceSession = { handle: string; label: string; lastActive: string; current: boolean; recorded: boolean };

export async function listSessions(db: AppDb, userId: string, currentSessionId: string): Promise<DeviceSession[]> {
  const res = await db.execute(sql`SELECT id, user_agent AS "userAgent",
      greatest(0, extract(epoch FROM now()::timestamp - coalesce(last_seen_at, created_at)))::float8 AS "idleSeconds"
    FROM sessions WHERE user_id = ${userId} AND expires_at > now()
    ORDER BY coalesce(last_seen_at, created_at) DESC LIMIT 30`);
  // The age is worked out in the database, so it is right whatever time zone the columns were written in.
  const now = Date.now();
  return (res.rows as { id: string; userAgent: string | null; idleSeconds: number | string }[]).map((r) => ({
    handle: sessionHandle(r.id),
    label: describeAgent(r.userAgent),
    lastActive: new Date(now - Number(r.idleSeconds) * 1000).toISOString(),
    current: r.id === currentSessionId,
    recorded: !!r.userAgent,
  }));
}

/**
 * Sign one session out by its handle, every session except the current one ("others"), or
 * every session from before devices were recorded ("unrecorded").
 */
export async function endSessions(db: AppDb, userId: string, currentSessionId: string, handle: string | "others" | "unrecorded"): Promise<number> {
  const res = await db.execute(sql`SELECT id, user_agent AS "userAgent" FROM sessions WHERE user_id = ${userId}`);
  const ids = (res.rows as { id: string; userAgent: string | null }[])
    .filter((r) => r.id !== currentSessionId && (handle === "others" || (handle === "unrecorded" ? !r.userAgent : sessionHandle(r.id) === handle)))
    .map((r) => r.id);
  if (!ids.length) return 0;
  const del = await db.execute(sql`DELETE FROM sessions WHERE user_id = ${userId} AND id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) RETURNING 1`);
  return del.rows.length;
}
