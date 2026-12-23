import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requestBaseUrl } from "@/lib/base-url";
import { googleLoginReady, googleSignInUrl } from "@/lib/google-login";
import { safeReturnPath } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

// Sends the person to Google. The state and nonce tie Google's answer to this browser.
export async function GET(req: Request) {
  const base = await requestBaseUrl();
  if (!googleLoginReady()) return NextResponse.redirect(`${base}/login`);
  const state = randomBytes(24).toString("hex"), nonce = randomBytes(24).toString("hex");
  const next = safeReturnPath(new URL(req.url).searchParams.get("next")).slice(0, 1000);
  (await cookies()).set("google_signin", JSON.stringify([state, nonce, next]), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/google", maxAge: 600,
  });
  return NextResponse.redirect(googleSignInUrl(`${base}/api/auth/google/callback`, state, nonce));
}
