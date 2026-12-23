// Signing in with Google. Separate from the Gmail connection: this asks only who the person is.
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDb } from "./db";
import { createUserAndTracker } from "./new-account";
import { hashPassword } from "./password";

export const googleLoginReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function googleSignInUrl(redirect: string, state: string, nonce: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirect, response_type: "code",
    scope: "openid email profile", prompt: "select_account", include_granted_scopes: "false", state, nonce,
  })}`;
}

export type GoogleProfile = { id: string; email: string; name: string; ownsEmail: boolean };

/**
 * Read Google's answer. The token comes straight from Google over HTTPS, so its signature needs
 * no second check, but it must be for this app, unexpired, and for the sign-in this browser began.
 */
export function readIdToken(token: string, nonce: string, now = Date.now()): GoogleProfile | null {
  let c: Record<string, unknown>;
  try { c = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")); } catch { return null; }
  if (!["https://accounts.google.com", "accounts.google.com"].includes(String(c.iss))) return null;
  if (c.aud !== process.env.GOOGLE_CLIENT_ID || !nonce || c.nonce !== nonce || !(Number(c.exp) * 1000 > now)) return null;
  if (typeof c.sub !== "string" || !c.sub || typeof c.email !== "string") return null;
  const email = c.email.trim().toLowerCase();
  return {
    id: c.sub, email, name: typeof c.name === "string" ? c.name.trim().slice(0, 100) : "",
    // Google speaks for Gmail and Google Workspace addresses. For any other address it only knows
    // that it was confirmed once, so that isn't enough to open an account here.
    ownsEmail: c.email_verified === true && (email.endsWith("@gmail.com") || (typeof c.hd === "string" && !!c.hd)),
  };
}

export async function fetchGoogleProfile(code: string, redirect: string, nonce: string): Promise<GoogleProfile | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "authorization_code", code, redirect_uri: redirect,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { id_token?: string };
  return res.ok && json.id_token ? readIdToken(json.id_token, nonce) : null;
}

export type GoogleSignIn =
  | { ok: true; userId: string; created: boolean }
  | { ok: false; problem: "google-email" | "google-confirm" | "google-other" };

/** Find, link or create the account for this Google profile. */
export async function accountForGoogle(db: AppDb, p: GoogleProfile): Promise<GoogleSignIn> {
  const linked = (await db.execute(sql`SELECT user_id AS id FROM user_google WHERE google_id = ${p.id}`)).rows[0] as { id: string } | undefined;
  if (linked) return { ok: true, userId: linked.id, created: false };
  if (!p.ownsEmail) return { ok: false, problem: "google-email" };

  const byEmail = async () => (await db.execute(sql`SELECT id, email_verified_at IS NOT NULL AS confirmed FROM users WHERE email = ${p.email}`))
    .rows[0] as { id: string; confirmed: boolean } | undefined;
  let user = await byEmail(), created = false;
  if (!user) {
    // No password is known to anyone; "Forgot password" sets one if it's ever wanted.
    const made = await createUserAndTracker(db, { email: p.email, name: p.name, passwordHash: hashPassword(randomBytes(32).toString("hex")), verified: true });
    if (made) { user = { id: made.userId, confirmed: true }; created = true; } else user = await byEmail();
  }
  // Somebody else could have typed this address when signing up, so an unconfirmed account is never joined.
  if (!user?.confirmed) return { ok: false, problem: "google-confirm" };
  const res = await db.execute(sql`INSERT INTO user_google(google_id, user_id, email) VALUES (${p.id}, ${user.id}, ${p.email})
    ON CONFLICT DO NOTHING RETURNING 1`);
  return res.rows.length ? { ok: true, userId: user.id, created } : { ok: false, problem: "google-other" };
}
