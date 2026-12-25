import { eq } from "drizzle-orm";
import type { AppDb } from "./db";
import { users } from "./db/schema";
import { emailConfigured, sendEmail } from "./email";
import { renderEmail } from "./email-template";
import { createUserAndTracker } from "./new-account";
import { hashPassword } from "./password";
import { rateLimit } from "./rate-limit";
import { requestBaseUrl } from "./base-url";
import { sendVerificationEmail } from "./verify";

export type SignUp = { next: "enter"; userId: string; workspaceId: string } | { next: "confirm" } | { next: "taken" };

/**
 * One sign-up for the website and the phone app. The account opens once the link sent to its email is used,
 * and the answer is the same whether or not the address already had an account: only its owner's inbox tells.
 * Without an email service (local use) there is no link to wait for, so the person goes straight in.
 */
export async function signUp(db: AppDb, who: { email: string; name: string; password: string }): Promise<SignUp> {
  const confirm = emailConfigured();
  const passwordHash = hashPassword(who.password);
  // An address gets only a few of these emails an hour, however many places ask for them.
  if (confirm && !(await rateLimit(`signup-to:${who.email}`, 3, 60 * 60 * 1000)).ok) return { next: "confirm" };
  const made = await createUserAndTracker(db, { email: who.email, name: who.name, passwordHash });
  if (made) {
    // Shared access also waits for this: pending invitations are accepted when the link is used.
    await sendVerificationEmail(made.userId, who.email, who.name);
    return confirm ? { next: "confirm" } : { next: "enter", ...made };
  }
  if (!confirm) return { next: "taken" };
  const [u] = await db.select({ id: users.id, name: users.name, verified: users.emailVerifiedAt }).from(users).where(eq(users.email, who.email)).limit(1);
  // Never confirmed: send the link again. The first password stays, so nobody can swap it by signing up again.
  if (u && !u.verified) await sendVerificationEmail(u.id, who.email, u.name);
  else if (u) {
    const base = await requestBaseUrl();
    await sendEmail(who.email, "You already have an Expense Tracker account", renderEmail({
      heading: "You already have an account",
      intro: "Someone just tried to create an Expense Tracker account with this email, which already has one. If it was you, sign in instead. You can choose a new password there if you forgot it.",
      cta: { label: "Sign in", url: `${base}/login` },
      footnote: "If this wasn't you, there is nothing to do. Your account hasn't changed.",
    }));
  }
  return { next: "confirm" };
}
