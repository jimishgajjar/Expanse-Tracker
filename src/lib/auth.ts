"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { workspacesForUser } from "./workspace";
import { signInTracker } from "./household-access";
import { users, workspaceMembers, workspaces } from "./db/schema";
import { updatePasswordAndSessions } from "./password-update";
import { safeReturnPath } from "./safe-redirect";
import { hashPassword, verifyPassword } from "./password";
import { createSession, destroySession, getCurrentUser, getSession } from "./session";
import { seed } from "./db/seed";
import { pilotAvailable } from "./pilot-release";
import { sendVerificationEmail } from "./verify";
import { rateLimit, clientIp, retryMessage } from "./rate-limit";
import { answerChallenge, createChallenge, needsSecondFactor } from "./mfa";

/** Holds the half-finished sign-in between the password step and the code step. */
const MFA_COOKIE = "et_signin_step";

const emailSchema = z.string().trim().email("Enter a valid email");
const passwordSchema = z.string().min(8, "Password must be at least 8 characters");

async function defaultWorkspaceId(userId: string): Promise<string | null> {
  return signInTracker(await workspacesForUser(userId),userId);
}

export async function signup(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const emailP = emailSchema.safeParse(formData.get("email"));
  if (!emailP.success) return emailP.error.issues[0].message;
  const pwP = passwordSchema.safeParse(formData.get("password"));
  if (!pwP.success) return pwP.error.issues[0].message;
  const email = emailP.data.toLowerCase();
  const name = String(formData.get("name") ?? "").trim();

  const limited = await rateLimit(`signup:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limited.ok) return retryMessage(limited.retryAfterSec);

  const db = await getDb();
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length) return "An account with this email already exists.";

  // New user → their own personal tracker.
  const [u] = await db.insert(users).values({ email, name, passwordHash: hashPassword(pwP.data) }).returning();
  const [w] = await db
    .insert(workspaces)
    .values({ name: `${name || email.split("@")[0]}'s tracker`, ownerId: u.id })
    .returning();
  await db.insert(workspaceMembers).values({ workspaceId: w.id, userId: u.id, role: "owner" });
  await seed(db, w.id, {emptyAccounts:pilotAvailable()});

  // Shared access is gated on email verification: any pending invitations for
  // this address are accepted only after the link is clicked (see verifyEmailToken).
  await sendVerificationEmail(u.id, email, name);

  await createSession(u.id, w.id);
  redirect(pilotAvailable() ? "/setup" : "/");
}

export async function login(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const emailP = emailSchema.safeParse(formData.get("email"));
  if (!emailP.success) return "Incorrect email or password.";
  const password = String(formData.get("password") ?? "");

  const limited = await rateLimit(`login:${emailP.data.toLowerCase()}`, 8, 10 * 60 * 1000);
  if (!limited.ok) return retryMessage(limited.retryAfterSec);

  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, emailP.data.toLowerCase())).limit(1);
  const isMatch = u && verifyPassword(password, u.passwordHash);
  if (!u || !isMatch) return "Incorrect email or password.";
  const next = safeReturnPath(formData.get("next"));
  if (await needsSecondFactor(db, u.id)) {
    const challenge = await createChallenge(db, u.id, next);
    (await cookies()).set(MFA_COOKIE, challenge, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600,
    });
    redirect("/login/verify");
  }
  await createSession(u.id, await defaultWorkspaceId(u.id));
  redirect(next);
}

/** The code step of sign-in, for people who turned on two-step sign-in. */
export async function verifySignInCode(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const jar = await cookies();
  const challenge = jar.get(MFA_COOKIE)?.value;
  if (!challenge) redirect("/login");
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return "Enter the code from your authenticator app.";
  const limited = await rateLimit(`mfa:${clientIp(await headers())}`, 20, 10 * 60 * 1000);
  if (!limited.ok) return retryMessage(limited.retryAfterSec);
  const db = await getDb();
  const result = await answerChallenge(db, challenge, code);
  if (!result.ok) {
    if (result.restart) jar.delete(MFA_COOKIE);
    return result.error;
  }
  jar.delete(MFA_COOKIE);
  await createSession(result.userId, await defaultWorkspaceId(result.userId));
  redirect(result.usedRecovery ? "/?tab=settings&recovery=used" : safeReturnPath(result.nextPath));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const user = await getCurrentUser();
  if (!user) return "You're not signed in.";
  const current = String(formData.get("current") ?? "");
  const nextP = passwordSchema.safeParse(formData.get("newPassword"));
  if (!nextP.success) return nextP.error.issues[0].message;
  if (!verifyPassword(current, user.passwordHash)) return "Current password is incorrect.";

  const session = await getSession();
  if (!session) return "You're not signed in.";
  await updatePasswordAndSessions(user.id, hashPassword(nextP.data), session.sessionId);
  return "ok";
}

export async function resendVerification(): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "You're not signed in." };
  if (user.emailVerifiedAt) return { ok: true };
  const limited = await rateLimit(`resend:${user.id}`, 3, 15 * 60 * 1000);
  if (!limited.ok) return { ok: false, error: retryMessage(limited.retryAfterSec) };
  await sendVerificationEmail(user.id, user.email, user.name);
  return { ok: true };
}

export async function deleteAccount(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const user = await getCurrentUser();
  if (!user) return "You're not signed in.";
  if (!verifyPassword(String(formData.get("password") ?? ""), user.passwordHash)) return "Password is incorrect.";

  // Cascades: owned workspaces (and their data), memberships, and sessions all go.
  // Transactions this user created in *other* people's trackers keep their data
  // (created_by is set to null) so shared history isn't lost.
  const db = await getDb();
  const deleted = await db.execute(sql`WITH owned AS MATERIALIZED (
    SELECT id FROM workspaces WHERE owner_id=${user.id} ORDER BY id FOR UPDATE
  ) DELETE FROM users WHERE id=${user.id} AND password_hash=${user.passwordHash}
    AND NOT EXISTS (SELECT 1 FROM owned JOIN workspace_members m ON m.workspace_id=owned.id WHERE m.user_id<>${user.id})
    AND NOT EXISTS (SELECT 1 FROM owned JOIN invitations i ON i.workspace_id=owned.id)
    RETURNING id`).catch(()=>null);
  if (!deleted?.rows.length) return "Closure paused. Resolve outstanding invitations and arrange ownership of shared trackers before closing your account. If your password just changed, sign in again.";
  await destroySession();
  redirect("/signup");
}
