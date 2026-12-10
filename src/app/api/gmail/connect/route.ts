import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getActiveWorkspace } from "@/lib/workspace";
import { requestBaseUrl } from "@/lib/base-url";
import { consentUrl, gmailConfigured } from "@/lib/gmail/google";

export const dynamic = "force-dynamic";

// Sends a signed-in editor to Google's own consent screen. The state value ties the answer
// to this browser and this tracker, so nobody else's approval can be attached here.
export async function GET() {
  const base = await requestBaseUrl();
  const [user, ws] = await Promise.all([getCurrentUser(), getActiveWorkspace()]);
  if (!user || !ws) return NextResponse.redirect(`${base}/login`);
  if (!gmailConfigured() || !["owner", "member"].includes(ws.role)) return NextResponse.redirect(`${base}/email-inbox`);
  const state = randomBytes(24).toString("hex");
  (await cookies()).set("gmail_oauth", `${state}.${ws.id}.${user.id}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/gmail", maxAge: 600,
  });
  return NextResponse.redirect(consentUrl(`${base}/api/gmail/callback`, state));
}
