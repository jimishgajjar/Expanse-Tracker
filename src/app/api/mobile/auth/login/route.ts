import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { headers } from "next/headers";
import { clientIp, rateLimit, retryMessage } from "@/lib/rate-limit";
import { verifyLogin } from "@/lib/password";
import { confirmToEnter } from "@/lib/verify";
import { askForCode, mobileSession } from "@/lib/mobile-sign-in";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().email(), password: z.string().min(1), code: z.string().trim().max(20).optional() });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const p = schema.safeParse(body);
  if (!p.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  const email = p.data.email.toLowerCase();
  const limited = await rateLimit(`login:${email}`, 8, 10 * 60 * 1000);
  if (!limited.ok) return NextResponse.json({ error: retryMessage(limited.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } });
  const from = await rateLimit(`login-ip:${clientIp(await headers())}`, 40, 10 * 60 * 1000);
  if (!from.ok) return NextResponse.json({ error: retryMessage(from.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(from.retryAfterSec) } });
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!verifyLogin(p.data.password, u?.passwordHash)) {
    return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
  }
  const unconfirmed = await confirmToEnter(u);
  if (unconfirmed) return NextResponse.json({ error: unconfirmed, code: "confirm_email" }, { status: 403 });
  return (await askForCode(db, u.id, p.data.code)) ?? mobileSession(u);
}
