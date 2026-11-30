import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { rateLimit, retryMessage } from "@/lib/rate-limit";
import { verifyPassword } from "@/lib/password";
import { createApiSession } from "@/lib/session";
import { userWorkspaces } from "@/lib/mobile-api";
import { signInTracker } from "@/lib/household-access";
import { checkSecondFactor, needsSecondFactor } from "@/lib/mfa";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().email(), password: z.string().min(1), code: z.string().trim().max(20).optional() });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const p = schema.safeParse(body);
  if (!p.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  const email = p.data.email.toLowerCase();
  const limited = await rateLimit(`login:${email}`, 8, 10 * 60 * 1000);
  if (!limited.ok) return NextResponse.json({ error: retryMessage(limited.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } });
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!u || !verifyPassword(p.data.password, u.passwordHash)) {
    return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
  }
  // Two-step sign-in applies to the app too: the password alone is not enough.
  if (await needsSecondFactor(db, u.id)) {
    if (!p.data.code) return NextResponse.json({ error: "Enter the code from your authenticator app.", code: "mfa_required" }, { status: 401 });
    if (!(await checkSecondFactor(db, u.id, p.data.code))) return NextResponse.json({ error: "That code didn't work. Try the newest code.", code: "mfa_required" }, { status: 401 });
  }

  const wss = await userWorkspaces(u.id);
  const active = signInTracker(wss,u.id);
  const token = await createApiSession(u.id, active);

  return NextResponse.json({
    token,
    user: { id: u.id, email: u.email, name: u.name, emailVerified: !!u.emailVerifiedAt },
    workspaces: wss,
    activeWorkspaceId: active,
  });
}
