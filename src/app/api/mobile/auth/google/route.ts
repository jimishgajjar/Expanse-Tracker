import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { readAppCode, spendAppCode } from "@/lib/app-google";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { googleLoginReady } from "@/lib/google-login";
import { askForCode, mobileSession } from "@/lib/mobile-sign-in";
import { clientIp, rateLimit, retryMessage } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Whether this server offers Google sign-in, so the app only shows a button that works. */
export async function GET() {
  return NextResponse.json({ ready: googleLoginReady() });
}

const schema = z.object({ code: z.string().regex(/^[0-9a-f]{64}$/), verifier: z.string().regex(/^[0-9a-f]{64}$/), mfa: z.string().trim().max(20).optional() });

/** Swap the one-time code from the browser for the app's own token. */
export async function POST(req: Request) {
  const expired = () => NextResponse.json({ error: "That Google sign-in took too long. Try again.", code: "google_expired" }, { status: 400 });
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return expired();
  const limited = await rateLimit(`google-app:${clientIp(await headers())}`, 30, 10 * 60 * 1000);
  if (!limited.ok) return NextResponse.json({ error: retryMessage(limited.retryAfterSec) }, { status: 429 });
  const db = await getDb();
  const id = await readAppCode(db, p.data.code, p.data.verifier);
  if (!id) return expired();
  const ask = await askForCode(db, id, p.data.mfa);
  if (ask) return ask;
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!(await spendAppCode(db, p.data.code)) || !u) return expired();
  return mobileSession(u);
}
