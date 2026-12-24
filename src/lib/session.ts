import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { switchSessionTracker } from "./session-tracker";
import { getDb } from "./db";
import { sessions, userPins, users, workspaceMembers, type User } from "./db/schema";
import { lockedSql } from "./pin";
import { REQUIRED_HEADER, VIEW_HEADER } from "./tracker-view";
import { SESSION_COOKIE } from "./auth-constants";
import { DEVICE_COOKIE, describeAgent, deviceIdForAgent, newDeviceId, recordDevice } from "./devices";
import { sendEmail } from "./email";
import { renderEmail } from "./email-template";

const DAYS = 30;
/** Marks a phone app token, so a copied website sign-in can't be passed off as one to skip the PIN. */
const APP_TOKEN = "app_";

/**
 * Note which device a new session belongs to, and email a heads-up the first time a new
 * device signs in. Best effort: sign-in never fails because of it (for example before
 * migration 0035 adds the columns).
 */
async function trackDevice(token: string, userId: string, deviceId: string, userAgent: string) {
  try {
    const db = await getDb();
    await db.execute(sql`UPDATE sessions SET device_id = ${deviceId}, user_agent = ${userAgent.slice(0, 400)}, last_seen_at = now() WHERE id = ${token}`);
    if (!(await recordDevice(db, userId, deviceId, userAgent))) return;
    const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    if (!u) return;
    const when = new Date().toUTCString();
    await sendEmail(u.email, "New sign-in to Expense Tracker", renderEmail({
      preheader: `${describeAgent(userAgent)} signed in to your account`,
      heading: "A new device signed in",
      intro: "Someone signed in to your Expense Tracker account from a device it hasn't seen before. If that was you, there's nothing to do.",
      detail: { rows: [{ label: "Device", value: describeAgent(userAgent) }, { label: "Time", value: when }] },
      footnote: "If this wasn't you, change your password straight away and sign out other devices in Settings, then turn on two-step sign-in.",
    }));
  } catch (error) {
    console.error("Device tracking skipped", error instanceof Error ? error.message : error);
  }
}

export async function createSession(userId: string, workspaceId: string | null) {
  const db = await getDb();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  // Signing in counts as entering the PIN.
  await db.insert(sessions).values({ id: token, userId, workspaceId, expiresAt, pinOkAt: sql`now()`, pinSeenAt: sql`now()` });
  const jar = await cookies();
  // A long-lived random id per browser, so "new device" means a new browser, not a new sign-in.
  const deviceId = jar.get(DEVICE_COOKIE)?.value || newDeviceId();
  jar.set(DEVICE_COOKIE, deviceId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 730 });
  await trackDevice(token, userId, deviceId, (await headers()).get("user-agent") ?? "");
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

/** Create a session row and return its token, without setting a cookie — for
    native/API clients that store the token themselves and send it as a Bearer. */
export async function createApiSession(userId: string, workspaceId: string | null): Promise<string> {
  const db = await getDb();
  const token = APP_TOKEN + randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  await db.insert(sessions).values({ id: token, userId, workspaceId, expiresAt });
  // Device details are best-effort: a session is still valid without them.
  const request = await (async () => { try { return await headers(); } catch { return null; } })();
  if (request) {
    const agent = request.get("user-agent") ?? "";
    await trackDevice(token, userId, request.get("x-device-id")?.slice(0, 64) || deviceIdForAgent(agent), agent);
  }
  return token;
}

/** The session row behind this request, whether or not it is waiting for its PIN. */
const loadSession = cache(async () => {
  const jar = await cookies();
  const request = await headers();
  const bearer = /^Bearer\s+(\S+)$/i.exec(request.get("authorization") ?? "");
  const token = bearer ? bearer[1] : jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ user: users, workspaceId: sessions.workspaceId, expiresAt: sessions.expiresAt, role: workspaceMembers.role, locked: lockedSql, pinUser: userPins.userId })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(workspaceMembers, and(eq(workspaceMembers.userId, sessions.userId), eq(workspaceMembers.workspaceId, sessions.workspaceId)))
    .leftJoin(userPins, eq(userPins.userId, sessions.userId))
    .where(eq(sessions.id, token))
    .limit(1);
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  // The PIN protects the web app. The phone app sends its own token and has no PIN screen, so with
  // a PIN on, only tokens made for the app are let past it. Older app sign-ins must sign in again.
  return { ...row, token, locked: bearer ? row.pinUser !== null && !token.startsWith(APP_TOKEN) : row.locked };
});

/** Signed in on this browser, but the PIN is owed before anything is shown. */
export async function pinOwed(): Promise<{ email: string; sessionId: string } | null> {
  const row = await loadSession();
  return row?.locked ? { email: row.user.email, sessionId: row.token } : null;
}

/** Validated session (user + active workspace), memoized per request. Null while the PIN is owed. */
export const getSession = cache(async (): Promise<{ user: User; workspaceId: string | null; sessionId: string; viewKey: string; expiresAt: Date } | null> => {
  const row = await loadSession();
  if (!row || row.locked) return null;
  const token = row.token;
  const request = await headers();
  const db = await getDb();
  const viewKey = createHash("sha256").update(JSON.stringify(["view-v1", token, row.workspaceId, row.role])).digest("hex");
  const expected = request.get(VIEW_HEADER);
  if ((expected !== null || request.has(REQUIRED_HEADER)) && expected !== viewKey) return null;
  // Last-active time for the devices list, written at most every 15 minutes per session.
  await db.execute(sql`UPDATE sessions SET last_seen_at = now() WHERE id = ${token}
    AND (last_seen_at IS NULL OR last_seen_at < now() - interval '15 minutes')`).catch(() => undefined);
  return { user: row.user, workspaceId: row.workspaceId, sessionId: token, viewKey, expiresAt:row.expiresAt };
});

export async function getCurrentUser(): Promise<User | null> {
  return (await getSession())?.user ?? null;
}

export async function setActiveWorkspace(workspaceId: string) {
  const session = await getSession();
  if (!session) throw Error("Reopen the tracker before switching.");
  await switchSessionTracker(session, workspaceId);
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token && ((await getSession())?.sessionId === token || (await pinOwed())?.sessionId === token)) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, token));
    jar.delete(SESSION_COOKIE);
  }
}
