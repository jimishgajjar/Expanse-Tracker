"use server";

import { getDb } from "./db";
import { getSession } from "./session";
import { verifyPassword } from "./password";
import { rateLimit, retryMessage } from "./rate-limit";
import { beginEnrolment, confirmEnrolment, disableMfa, mfaState } from "./mfa";
import { endSessions, listSessions, type DeviceSession } from "./devices";
import { mfaAvailable } from "./totp";
import { hasPin, signedInRecently } from "./pin";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function me() {
  const session = await getSession();
  if (!session) throw new Error("You're not signed in.");
  return session;
}
const failure = (e: unknown): { ok: false; error: string } => ({
  ok: false,
  error: e instanceof Error && /relation .* does not exist/.test(e.message)
    ? "This needs a database update that hasn't been applied yet."
    : e instanceof Error ? e.message : "Something went wrong",
});

export async function securityOverview(): Promise<Result<{ mfa: { enabled: boolean; recoveryLeft: number; available: boolean }; pin: { on: boolean; recent: boolean }; sessions: DeviceSession[] }>> {
  try {
    const s = await me();
    const db = await getDb();
    const [mfa, sessions, on, recent] = await Promise.all([mfaState(db, s.user.id), listSessions(db, s.user.id, s.sessionId), hasPin(db, s.user.id), signedInRecently(db, s.sessionId)]);
    return { ok: true, mfa: { ...mfa, available: mfaAvailable() }, pin: { on, recent }, sessions };
  } catch (e) { return failure(e); }
}

export async function startTwoStep(): Promise<Result<{ secret: string; uri: string }>> {
  try {
    const s = await me();
    if (!mfaAvailable()) return { ok: false, error: "Two-step sign-in needs MFA_ENCRYPTION_KEY set on the server first." };
    const r = await beginEnrolment(await getDb(), s.user.id, s.user.email);
    return r.ok ? { ok: true, secret: r.secret, uri: r.uri } : r;
  } catch (e) { return failure(e); }
}

export async function finishTwoStep(code: string): Promise<Result<{ recoveryCodes: string[] }>> {
  try {
    const s = await me();
    const limited = await rateLimit(`mfa-setup:${s.user.id}`, 10, 10 * 60 * 1000);
    if (!limited.ok) return { ok: false, error: retryMessage(limited.retryAfterSec) };
    const r = await confirmEnrolment(await getDb(), s.user.id, String(code));
    return r.ok ? { ok: true, recoveryCodes: r.recoveryCodes } : r;
  } catch (e) { return failure(e); }
}

/** Turning it off needs the password, so a borrowed unlocked session cannot weaken sign-in. */
export async function stopTwoStep(password: string): Promise<Result> {
  try {
    const s = await me();
    const limited = await rateLimit(`mfa-off:${s.user.id}`, 5, 10 * 60 * 1000);
    if (!limited.ok) return { ok: false, error: retryMessage(limited.retryAfterSec) };
    if (!verifyPassword(String(password), s.user.passwordHash)) return { ok: false, error: "Password is incorrect." };
    await disableMfa(await getDb(), s.user.id);
    return { ok: true };
  } catch (e) { return failure(e); }
}

export async function signOutDevice(handle: string | "others" | "unrecorded"): Promise<Result<{ ended: number }>> {
  try {
    const s = await me();
    const ended = await endSessions(await getDb(), s.user.id, s.sessionId, handle === "others" || handle === "unrecorded" ? handle : String(handle).slice(0, 40));
    return { ok: true, ended };
  } catch (e) { return failure(e); }
}
