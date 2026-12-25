import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appReturn, isChallenge } from "@/lib/app-google";
import { requestBaseUrl } from "@/lib/base-url";
import { googleLoginReady, googleSignInUrl } from "@/lib/google-login";
import { safeReturnPath } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

// Sends the person to Google. The state and nonce tie Google's answer to this browser.
export async function GET(req: Request) {
  const base = await requestBaseUrl();
  const query = new URL(req.url).searchParams;
  // The phone app opens this in the phone's browser and says where to come back to.
  const challenge = query.get("app"), returnTo = appReturn(query.get("return"));
  if (query.has("app") && (!isChallenge(challenge) || !returnTo)) return new NextResponse("This sign-in link isn't valid. Start again in the app.", { status: 400 });
  if (!googleLoginReady()) return NextResponse.redirect(`${base}/login`);
  const state = randomBytes(24).toString("hex"), nonce = randomBytes(24).toString("hex");
  const next = safeReturnPath(query.get("next")).slice(0, 1000);
  (await cookies()).set("google_signin", JSON.stringify([state, nonce, next, ...(challenge && returnTo ? [challenge, returnTo] : [])]), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/google", maxAge: 600,
  });
  return NextResponse.redirect(googleSignInUrl(`${base}/api/auth/google/callback`, state, nonce));
}
