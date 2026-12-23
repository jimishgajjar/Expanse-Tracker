"use server";

import { redirect } from "next/navigation";
import { getDb } from "./db";
import { destroySession, getSession, pinOwed } from "./session";
import { answerPin, easyPin, hasPin, lockSession, removePin, savePin, signedInRecently, validPin } from "./pin";

type Result = { ok: true } | { ok: false; error: string; signedOut?: boolean };

const wrong = (left: number): Result => left > 0
  ? { ok: false, error: `That PIN is wrong. ${left} ${left === 1 ? "try" : "tries"} left.` }
  : { ok: false, error: "Too many wrong PINs. Sign in again.", signedOut: true };

export async function unlockWithPin(pin: string): Promise<Result> {
  // Either the session is waiting for its PIN, or it is open and only this new tab is.
  const session = (await pinOwed()) ?? (await getSession());
  if (!session) return { ok: false, error: "Sign in again.", signedOut: true };
  const db = await getDb();
  if ("user" in session && !(await hasPin(db, session.user.id))) return { ok: true };
  const answer = await answerPin(db, session.sessionId, String(pin));
  return answer.ok ? answer : wrong(answer.left);
}

/** From the PIN screen: sign out here, then sign in with a password or Google. */
export async function signOutForPin() {
  await destroySession();
  redirect("/login");
}

/** The right to change the PIN: nothing set yet, a recent sign-in, or the current PIN. */
async function allowed(current: string): Promise<{ user: string; session: string } | Result> {
  const s = await getSession();
  if (!s) return { ok: false, error: "You're not signed in.", signedOut: true };
  const db = await getDb();
  if ((await hasPin(db, s.user.id)) && !(await signedInRecently(db, s.sessionId))) {
    if (!validPin(current)) return { ok: false, error: "Enter your current PIN." };
    const answer = await answerPin(db, s.sessionId, current);
    if (!answer.ok) return wrong(answer.left);
  }
  return { user: s.user.id, session: s.sessionId };
}

export async function setPin(pin: string, current: string): Promise<Result> {
  if (!validPin(pin)) return { ok: false, error: "Choose 4 numbers." };
  if (easyPin(pin)) return { ok: false, error: "That PIN is easy to guess. Choose another." };
  const who = await allowed(String(current));
  if ("ok" in who) return who;
  await savePin(await getDb(), who.user, who.session, pin);
  return { ok: true };
}

export async function turnOffPin(current: string): Promise<Result> {
  const who = await allowed(String(current));
  if ("ok" in who) return who;
  await removePin(await getDb(), who.user);
  return { ok: true };
}

export async function lockNow(): Promise<Result> {
  const s = await getSession();
  if (s && (await hasPin(await getDb(), s.user.id))) await lockSession(await getDb(), s.sessionId);
  return { ok: true };
}
