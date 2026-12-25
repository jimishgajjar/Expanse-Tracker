import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { createApiSession } from "@/lib/session";
import { signUp } from "@/lib/sign-up";
import { passwordProblem } from "@/lib/password-rules";
import { rateLimit, clientIp, retryMessage } from "@/lib/rate-limit";
import { userWorkspaces } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string(),
  name: z.string().trim().max(100, "Use at most 100 characters for your name").optional().default(""),
});

export async function POST(req: Request) {
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0].message }, { status: 400 });
  const email = p.data.email.toLowerCase();
  const weak = passwordProblem(p.data.password, email);
  if (weak) return NextResponse.json({ error: weak }, { status: 400 });

  const limited = await rateLimit(`signup:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limited.ok) return NextResponse.json({ error: retryMessage(limited.retryAfterSec) }, { status: 429 });

  const made = await signUp(await getDb(), { email, name: p.data.name, password: p.data.password });
  if (made.next === "taken") return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  // No token yet: the account opens once the link in the email is used.
  if (made.next === "confirm") return NextResponse.json({ confirm: true });

  return NextResponse.json({
    token: await createApiSession(made.userId, made.workspaceId),
    user: { id: made.userId, email, name: p.data.name, emailVerified: false },
    workspaces: await userWorkspaces(made.userId),
    activeWorkspaceId: made.workspaceId,
  });
}
