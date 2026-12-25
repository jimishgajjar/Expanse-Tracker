"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { passwordResets, users } from "./db/schema";
import { consumePasswordReset } from "./password-update";
import { acceptPendingInvites } from "./verify";
import { hashPassword } from "./password";
import { passwordProblem } from "./password-rules";
import { finishSignIn } from "./sign-in";
import { sendEmail } from "./email";
import { renderEmail } from "./email-template";
import { rateLimit } from "./rate-limit";
import { requestBaseUrl } from "./base-url";

export async function requestPasswordReset(_prev: string | undefined, formData: FormData): Promise<string> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (email) {
    const limited = await rateLimit(`reset:${email}`, 5, 15 * 60 * 1000);
    if (!limited.ok) return "sent"; // silently throttle without revealing anything
    const db = await getDb();
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (u) {
      const token = randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await db.insert(passwordResets).values({ id: token, userId: u.id, expiresAt });

      const base = await requestBaseUrl();
      const link = `${base}/reset?token=${token}`;
      await sendEmail(
        email,
        "Reset your Expense Tracker password",
        renderEmail({
          heading: "Reset your password",
          intro: "We received a request to reset your Expense Tracker password. Choose a new one with the button below.",
          cta: { label: "Reset password", url: link },
          footnote: "This link expires in 1 hour. If you didn't request it, you can safely ignore this email.",
        }),
      );
    }
  }
  // Always the same response — don't reveal whether an account exists.
  return "sent";
}

export async function resetPassword(_prev: string | undefined, formData: FormData): Promise<string | undefined> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const weak = passwordProblem(password);
  if (weak) return weak;
  if (password !== String(formData.get("confirm") ?? "")) return "Passwords don't match.";

  const userId = await consumePasswordReset(token, hashPassword(password));
  if (!userId) return "This reset link is invalid or has expired.";

  // The link proved the address is theirs, so invitations waiting for it can be accepted.
  const [u] = await (await getDb()).select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (u) await acceptPendingInvites(userId, u.email).catch(() => 0);

  // Sign them in. With two-step sign-in on, the emailed link alone isn't enough: the code is still asked for.
  redirect(await finishSignIn(userId, "/"));
}
