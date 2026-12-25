// What a member is told about their own Gmail: new emails to review, and a connection that stopped working.
import { sql } from "drizzle-orm";
import type { AppDb } from "../db";
import { sendEmail } from "../email";
import { renderEmail } from "../email-template";
import { notifyWorkspace } from "../notify";
import { RECONNECT } from "./google";
import type { Found } from "./inbox";

const QUIET_DAYS = 3;

/** One notice per member whose check found something new. Nobody else in the household hears about it, and no amounts are shown. */
export async function notifyNewEmails(found: Found[]): Promise<number> {
  let told = 0;
  for (const f of found.filter((x) => x.found > 0)) {
    const what = f.found === 1 ? "1 new bank email" : `${f.found} new bank emails`;
    if (await notifyWorkspace(f.workspace, {
      topic: "emails", only: f.user, title: `${what} to review`,
      body: `${what} ${f.found === 1 ? "is" : "are"} waiting. Nothing is added to your tracker until you check it.`,
      heading: `${what} to review`, ctaLabel: "Review emails", url: "/email-inbox", tag: "bank-emails",
    })) told++;
  }
  return told;
}

/** Email the member once when Google drops a connection, or when a mailbox could not be read for three days. */
export async function alertBrokenMailboxes(db: AppDb, now = new Date()): Promise<number> {
  const at = now.toISOString(), quiet = new Date(now.getTime() - QUIET_DAYS * 86_400_000).toISOString();
  const rows = (await db.execute(sql`UPDATE gmail_connections g SET alerted_at=${at}::timestamp FROM users u
    WHERE u.id=g.user_id AND u.email_verified_at IS NOT NULL AND g.alerted_at IS NULL AND g.last_error IS NOT NULL
      AND (g.last_error=${RECONNECT} OR coalesce(g.synced_at, g.created_at) < ${quiet}::timestamp)
      AND EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=g.workspace_id AND m.user_id=g.user_id)
    RETURNING g.workspace_id, g.user_id, g.email, g.last_error, u.email AS login`)).rows as { workspace_id: string; user_id: string; email: string; last_error: string; login: string }[];
  let told = 0;
  for (const r of rows) {
    const base = process.env.APP_URL, lost = r.last_error === RECONNECT;
    const sent = await sendEmail(r.login, "Your Gmail connection stopped working", renderEmail({
      preheader: "New bank emails are not being found.", heading: "Your Gmail connection stopped working",
      intro: lost ? "Google no longer lets Expense Tracker read this mailbox, so new bank emails are not being found. Connect it again to carry on."
        : "This mailbox could not be checked for a few days, so new bank emails may be missing. Open Card emails and check again.",
      detail: { rows: [{ label: "Gmail", value: r.email }] },
      cta: base ? { label: lost ? "Connect again" : "Open Card emails", url: base + "/email-inbox" } : undefined,
      footnote: "Sent once, because you connected this Gmail to your tracker.",
    }));
    if (sent) told++;
    else await db.execute(sql`UPDATE gmail_connections SET alerted_at=NULL WHERE workspace_id=${r.workspace_id} AND user_id=${r.user_id} AND email=${r.email}`);
  }
  return told;
}
