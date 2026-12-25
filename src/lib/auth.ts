"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { users } from "./db/schema";
import { signUp } from "./sign-up";
import { passwordProblem } from "./password-rules";
import { MFA_COOKIE, defaultWorkspaceId, finishSignIn } from "./sign-in";
import { updatePasswordAndSessions } from "./password-update";
import { safeReturnPath } from "./safe-redirect";
import { hashPassword, verifyLogin, verifyPassword } from "./password";
import { createSession, destroySession, getCurrentUser, getSession } from "./session";
import { pilotAvailable } from "./pilot-release";
import { confirmToEnter, confirmWithPassword, sendVerificationEmail } from "./verify";
import { rateLimit, clientIp, retryMessage } from "./rate-limit";
import { answerChallenge } from "./mfa";
import { SIGNUP_CONFIRM } from "./auth-constants";

const emailSchema = z.string().trim().email("Enter a valid email");

export async function signup(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const emailP = emailSchema.safeParse(formData.get("email"));
  if (!emailP.success) return emailP.error.issues[0].message;
  const password = String(formData.get("password") ?? "");
  const email = emailP.data.toLowerCase();
  const weak = passwordProblem(password, email);
  if (weak) return weak;
  const name = String(formData.get("name") ?? "").trim();

  const limited = await rateLimit(`signup:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limited.ok) return retryMessage(limited.retryAfterSec);

  const made = await signUp(await getDb(), { email, name, password });
  if (made.next === "taken") return "An account with this email already exists.";
  if (made.next === "confirm") return SIGNUP_CONFIRM;
  await createSession(made.userId, made.workspaceId);
  redirect(pilotAvailable() ? "/setup" : "/");
}

export async function login(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const emailP = emailSchema.safeParse(formData.get("email"));
  if (!emailP.success) return "Incorrect email or password.";
  const password = String(formData.get("password") ?? "");

  const limited = await rateLimit(`login:${emailP.data.toLowerCase()}`, 8, 10 * 60 * 1000);
  if (!limited.ok) return retryMessage(limited.retryAfterSec);

  // Also per connection, so one place can't try a few passwords on many accounts.
  const from = await rateLimit(`login-ip:${clientIp(await headers())}`, 40, 10 * 60 * 1000);
  if (!from.ok) return retryMessage(from.retryAfterSec);

  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, emailP.data.toLowerCase())).limit(1);
  if (!verifyLogin(password, u?.passwordHash)) return "Incorrect email or password.";
  const unconfirmed = await confirmToEnter(u);
  if (unconfirmed) return unconfirmed;
  redirect(await finishSignIn(u.id, safeReturnPath(formData.get("next"))));
}

/** The link in the sign-up email leads here: confirm the address and go straight in. */
export async function confirmEmail(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const res = await confirmWithPassword(String(formData.get("token") ?? ""), String(formData.get("password") ?? ""));
  if (!res.ok) { if (res.dead) redirect("/verify"); return res.error; }
  redirect(await finishSignIn(res.userId, pilotAvailable() ? "/setup" : "/"));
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
  const next = String(formData.get("newPassword") ?? "");
  const weak = passwordProblem(next, user.email);
  if (weak) return weak;
  if (!verifyPassword(current, user.passwordHash)) return "Current password is incorrect.";

  const session = await getSession();
  if (!session) return "You're not signed in.";
  await updatePasswordAndSessions(user.id, hashPassword(next), session.sessionId);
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
