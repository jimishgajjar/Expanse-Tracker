import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requestBaseUrl } from "@/lib/base-url";
import { getDb } from "@/lib/db";
import { accountForGoogle, fetchGoogleProfile, googleLoginReady } from "@/lib/google-login";
import { pilotAvailable } from "@/lib/pilot-release";
import { safeReturnPath } from "@/lib/safe-redirect";
import { finishSignIn } from "@/lib/sign-in";
import { acceptPendingInvites } from "@/lib/verify";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(req: Request) {
  const base = await requestBaseUrl();
  const back = (problem: string) => NextResponse.redirect(`${base}/login?problem=${problem}`);
  const query = new URL(req.url).searchParams;
  const jar = await cookies();
  let begun: unknown;
  try { begun = JSON.parse(jar.get("google_signin")?.value ?? ""); } catch { /* handled below */ }
  jar.delete({ name: "google_signin", path: "/api/auth/google" });
  if (!googleLoginReady()) return NextResponse.redirect(`${base}/login`);
  if (query.get("error")) return back("google-cancelled");
  const [state, nonce, next] = Array.isArray(begun) ? begun.map(String) : [];
  const code = query.get("code");
  if (!code || !state || !nonce || !same(state, query.get("state") ?? "")) return back("google-expired");
  try {
    const profile = await fetchGoogleProfile(code, `${base}/api/auth/google/callback`, nonce);
    if (!profile) return back("google");
    const found = await accountForGoogle(await getDb(), profile);
    if (!found.ok) return back(found.problem);
    if (found.created) await acceptPendingInvites(found.userId, profile.email).catch(() => 0);
    const path = await finishSignIn(found.userId, found.created && pilotAvailable() ? "/setup" : safeReturnPath(next));
    return NextResponse.redirect(`${base}${path}`);
  } catch (e) {
    console.error("Google sign-in failed", e instanceof Error ? e.message : e);
    return back("google");
  }
}
