import { NextResponse } from "next/server";
import { checkGmailOnOpen } from "@/lib/gmail/actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The quiet check when the website is opened. A plain request, not a server action:
 * actions run one after another, and a slow Gmail must never hold up someone saving an entry.
 */
export async function POST() {
  const r = await checkGmailOnOpen();
  return NextResponse.json({ found: r.ok ? r.found : 0 }, { status: r.ok ? 200 : 403, headers: { "Cache-Control": "private, no-store" } });
}
