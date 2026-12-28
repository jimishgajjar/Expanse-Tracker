import { cookies } from "next/headers";
import { getDb } from "./db";
import { createChallenge, needsSecondFactor } from "./mfa";
import { createSession } from "./session";
import { trackerAtSignIn } from "./shared-tracker";
import { workspacesForUser } from "./workspace";

/** Holds the half-finished sign-in between the first step and the code step. */
export const MFA_COOKIE = "et_signin_step";

export async function defaultWorkspaceId(userId: string): Promise<string | null> {
  return trackerAtSignIn(userId, await workspacesForUser(userId));
}

/**
 * The password or Google account was right: open the session, or ask for the two-step code
 * first when that is on. Returns where to go.
 */
export async function finishSignIn(userId: string, next: string): Promise<string> {
  const db = await getDb();
  if (await needsSecondFactor(db, userId)) {
    const challenge = await createChallenge(db, userId, next);
    (await cookies()).set(MFA_COOKIE, challenge, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600,
    });
    return "/login/verify";
  }
  await createSession(userId, await defaultWorkspaceId(userId));
  return next;
}
