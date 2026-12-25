import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getActiveRole } from "@/lib/workspace";
import { canEditSharedLedger } from "@/lib/household-access";
import { addEmailEntries, addEmailEntry, checkGmail, checkGmailOnOpen, disconnectGmail, ignoreEmailEntry } from "@/lib/gmail/actions";
import { gmailConfigured } from "@/lib/gmail/google";
import { getConnections, listEntries } from "@/lib/gmail/inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Card emails waiting for this member. Each member only ever sees their own. */
export async function GET() {
  const s = await getSession();
  if (!s) return answer({ error: "Unauthorized" }, 401);
  if (!s.workspaceId || !canEditSharedLedger(await getActiveRole())) return answer({ error: "Editing access is required to add entries from email." }, 403);
  const db = await getDb(), member = { workspace: s.workspaceId, user: s.user.id };
  const [connections, entries] = await Promise.all([getConnections(db, member), listEntries(db, member)]);
  return answer({ configured: gmailConfigured(), connections, entries });
}

/** The same actions as the website's Card emails page, with the same checks. */
export async function POST(req: Request) {
  if (!(await getSession())) return answer({ error: "Unauthorized" }, 401);
  const body = (await req.json().catch(() => null)) as { action?: string; id?: string; email?: string; entry?: unknown; entries?: unknown } | null;
  const res = body?.action === "check" ? await checkGmail()
    : body?.action === "open" ? await checkGmailOnOpen()
    : body?.action === "add-many" ? await addEmailEntries(body.entries)
    : body?.action === "add" ? await addEmailEntry(body.entry)
    : body?.action === "ignore" ? await ignoreEmailEntry(String(body.id ?? ""))
    : body?.action === "disconnect" ? await disconnectGmail(String(body.email ?? ""))
    : null;
  if (!res) return answer({ error: "Unknown request." }, 400);
  if (!res.ok) return answer({ error: res.error }, 400);
  return answer({ configured: gmailConfigured(), ...res });
}
