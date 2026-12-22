import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { getActiveWorkspace } from "@/lib/workspace";
import { requestBaseUrl } from "@/lib/base-url";
import { exchangeCode, gmailConfigured } from "@/lib/gmail/google";
import { saveConnection, syncMailbox } from "@/lib/gmail/inbox";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Google returns here after the consent screen. Nothing is saved unless the answer belongs to
// the same browser, member and tracker that asked.
export async function GET(req: Request) {
  const base = await requestBaseUrl();
  const back = (problem?: string) => NextResponse.redirect(`${base}/email-inbox${problem ? `?problem=${problem}` : "?connected=1"}`);
  const url = new URL(req.url);
  const jar = await cookies();
  const [state = "", workspace = "", userId = ""] = (jar.get("gmail_oauth")?.value ?? "").split(".");
  jar.delete({ name: "gmail_oauth", path: "/api/gmail" });
  const [user, ws] = await Promise.all([getCurrentUser(), getActiveWorkspace()]);
  if (!user || !ws) return NextResponse.redirect(`${base}/login`);
  if (!gmailConfigured()) return back("setup");
  if (url.searchParams.get("error")) return back("cancelled");
  const code = url.searchParams.get("code");
  if (!code || !state || !same(state, url.searchParams.get("state") ?? "") || workspace !== ws.id || userId !== user.id || !["owner", "member"].includes(ws.role)) return back("expired");
  try {
    const { refresh, email } = await exchangeCode(code, `${base}/api/gmail/callback`);
    const db = await getDb();
    const member = { workspace: ws.id, user: user.id };
    await saveConnection(db, member, email, refresh);
    // A first look right away; if it fails the connection still stands and can be checked again.
    await syncMailbox(db, member, email).catch(() => 0);
    return back();
  } catch (e) {
    console.error("Gmail connection failed", e instanceof Error ? e.message : e);
    return back("google");
  }
}
