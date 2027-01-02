// Storage and syncing for card and bank account emails. Nothing here adds to the ledger: it only keeps suggestions.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDb } from "../db";
import { todayIn } from "../regions";
import { fetchMail, GmailError, revoke, seal } from "./google";
import { MERCHANT_KEY_SQL } from "../import-category-suggest";
import { suggestForEmails } from "./suggest";
import { readMail, type KnownCard, type Kind } from "./parse";

export type Member = { workspace: string; user: string };
export type Connection = { email: string; syncedAt: string | null; lastError: string | null };
export type Entry = {
  id: string; mailbox: string; kind: Kind; amount: number | null; merchant: string; last4: string | null; accountId: string | null;
  date: string; due: string | null; minimum: number | null; subject: string; sender: string; status: "pending" | "added" | "ignored";
  /** A matching entry already exists in the tracker within a few days of this one. */
  recorded: boolean;
  /** That entry, so the member can tell whether it is the same payment. */
  match: { name: string; date: string; account: string } | null;
  /** Another waiting email describes the same payment. */
  repeated: boolean;
  /** From the member's shop rules, or how this shop was filed before. */
  category: string | null;
  /** Nothing is missing or doubtful, so it can be added without opening it. */
  ready: boolean;
};

const FIRST_DAYS = 30, OVERLAP_SECONDS = 86_400, PER_SYNC = 60, FRESH_MINUTES = 30;
const SEARCH = "-category:promotions -category:social {card mastercard visa amex statement payment purchase transaction refund debited credited withdrawn withdrawal deposited \"direct deposit\" \"e-transfer\" interac upi " +
  // The same alerts in French, Spanish, Portuguese, German, Italian and Dutch. Only words an English email would not use, so they don't crowd out others.
  "\"votre carte\" \"carte de crédit\" \"votre relevé\" \"votre paiement\" \"votre compte\" virement \"tu tarjeta\" \"su tarjeta\" \"estado de cuenta\" \"tu cuenta\" \"su cuenta\" " +
  "\"seu cartão\" \"sua fatura\" \"sua conta\" pix kreditkarte kartenzahlung lastschrift kontoauszug \"ihr konto\" \"carta di credito\" \"tua carta\" \"estratto conto\" addebito bonifico " +
  "creditcard betaalpas rekeningafschrift afgeschreven bijgeschreven}";
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const text = (v: unknown) => (v === null || v === undefined ? null : String(v));
// Stored as UTC without saying so. Spelled out here, or a computer in another time zone reads it hours off.
const syncedAt = sql`to_char(synced_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** Every Gmail this member has connected here, oldest first. */
export async function getConnections(db: AppDb, m: Member): Promise<Connection[]> {
  const rows = (await db.execute(sql`SELECT email, ${syncedAt} AS synced_at, last_error FROM gmail_connections
    WHERE workspace_id=${m.workspace} AND user_id=${m.user} ORDER BY created_at, email`)).rows as Record<string, unknown>[];
  return rows.map((r) => ({ email: String(r.email), syncedAt: text(r.synced_at), lastError: text(r.last_error) }));
}

export async function saveConnection(db: AppDb, m: Member, email: string, refresh: string): Promise<void> {
  const token = seal(refresh, m.workspace, m.user);
  const first = !(await db.execute(sql`SELECT 1 FROM gmail_connections WHERE workspace_id=${m.workspace} AND user_id=${m.user} LIMIT 1`)).rows.length;
  await db.execute(sql`INSERT INTO gmail_connections(workspace_id, user_id, email, token) VALUES (${m.workspace}, ${m.user}, ${email}, ${token})
    ON CONFLICT (workspace_id, user_id, email) DO UPDATE SET token=excluded.token, last_error=NULL, alerted_at=NULL`);
  // Told about new emails the same ways they already chose for other notices; Settings changes it.
  if (first) await db.execute(sql`INSERT INTO notification_preferences(workspace_id, user_id, topic, channel)
    SELECT DISTINCT workspace_id, user_id, 'emails', channel FROM notification_preferences WHERE workspace_id=${m.workspace} AND user_id=${m.user}
    ON CONFLICT DO NOTHING`);
}

/** Forget one mailbox and what is still waiting from it. Entries already added stay in the tracker. */
export async function removeConnection(db: AppDb, m: Member, email: string): Promise<void> {
  const r = (await db.execute(sql`DELETE FROM gmail_connections WHERE workspace_id=${m.workspace} AND user_id=${m.user} AND email=${email} RETURNING token`)).rows[0] as { token: string } | undefined;
  await db.execute(sql`DELETE FROM email_entries WHERE workspace_id=${m.workspace} AND user_id=${m.user} AND mailbox=${email} AND status='pending'`);
  // Google withdraws access for the whole mailbox, so leave it alone while another member or tracker still uses it.
  const shared = (await db.execute(sql`SELECT 1 FROM gmail_connections WHERE email=${email} LIMIT 1`)).rows.length > 0;
  if (r && !shared) await revoke(r.token, m.workspace, m.user);
}

async function accountsOf(db: AppDb, workspace: string): Promise<KnownCard[]> {
  const rows = (await db.execute(sql`SELECT a.id, a.name, a.type, d.last4, d.bank FROM accounts a LEFT JOIN card_details d ON d.account_id=a.id AND d.workspace_id=a.workspace_id
    WHERE a.workspace_id=${workspace} AND NOT a.archived`)).rows as Record<string, unknown>[];
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), type: String(r.type), last4: text(r.last4), bank: text(r.bank) }));
}

/** Check every Gmail the member connected. One that fails keeps its own error and never stops the others. */
export async function syncMember(db: AppDb, m: Member, now = new Date()): Promise<number> {
  const boxes = await getConnections(db, m);
  if (!boxes.length) throw new GmailError("revoked", "Gmail is not connected.");
  const results = await Promise.allSettled(boxes.map((b) => syncMailbox(db, m, b.email, now)));
  const worked = results.filter((r) => r.status === "fulfilled");
  if (!worked.length) throw (results[0] as PromiseRejectedResult).reason;
  return worked.reduce((n, r) => n + r.value, 0);
}

/** When the tracker is opened: look only in mailboxes not checked in the last half hour. A failure shows on the Card emails page, never here. */
export async function syncDue(db: AppDb, m: Member, now = new Date()): Promise<number> {
  const due = (await getConnections(db, m)).filter((b) => !b.syncedAt || now.getTime() - Date.parse(b.syncedAt) >= FRESH_MINUTES * 60_000);
  const results = await Promise.allSettled(due.map((b) => syncMailbox(db, m, b.email, now)));
  return results.reduce((n, r) => n + (r.status === "fulfilled" ? r.value : 0), 0);
}

/** Read one mailbox's new card emails into the waiting list. Returns how many new suggestions were found. */
export async function syncMailbox(db: AppDb, m: Member, email: string, now = new Date()): Promise<number> {
  const c = (await db.execute(sql`SELECT g.token, ${syncedAt} AS synced_at, s.timezone, s.currency_code FROM gmail_connections g LEFT JOIN app_settings s ON s.workspace_id=g.workspace_id
    WHERE g.workspace_id=${m.workspace} AND g.user_id=${m.user} AND g.email=${email}`)).rows[0] as { token: string; synced_at: string | null; timezone: string | null; currency_code: string | null } | undefined;
  if (!c) throw new GmailError("revoked", "Gmail is not connected.");
  const since = c.synced_at ? Math.floor(Date.parse(c.synced_at) / 1000) - OVERLAP_SECONDS : Math.floor(now.getTime() / 1000) - FIRST_DAYS * 86_400;
  const seen = new Set(((await db.execute(sql`SELECT message_id FROM email_entries WHERE workspace_id=${m.workspace} AND user_id=${m.user}
    AND received_at > now() - interval '60 days'`)).rows as { message_id: string }[]).map((r) => r.message_id));
  try {
    const [mails, accounts] = await Promise.all([fetchMail(c.token, m.workspace, m.user, `after:${since} ${SEARCH}`, PER_SYNC, seen), accountsOf(db, m.workspace)]);
    let added = 0;
    for (const mail of mails) {
      const r = readMail({ from: mail.from, subject: mail.subject, text: mail.text, receivedOn: todayIn(c.timezone, mail.received) }, accounts, c.currency_code);
      if (!r) continue;
      // Money in another currency is never converted: the amount waits for the member, with the original in the note.
      const merchant = r.foreign ? `${r.merchant} (${r.foreign})`.trim() : r.merchant;
      // Only what was read is kept: never the body of the email.
      const res = await db.execute(sql`INSERT INTO email_entries(id, workspace_id, user_id, mailbox, message_id, received_at, sender, subject, kind, amount, merchant, last4, account_id, on_date, due, minimum)
        VALUES (${randomUUID()}, ${m.workspace}, ${m.user}, ${email}, ${mail.id}, ${mail.received.toISOString()}::timestamp, ${mail.from}, ${mail.subject}, ${r.kind},
          ${r.amount === null ? null : String(r.amount)}::numeric, ${merchant}, ${r.last4}, ${r.accountId}, ${r.date}::date, ${r.due}::date, ${r.minimum === null ? null : String(r.minimum)}::numeric)
        ON CONFLICT (workspace_id, user_id, message_id) DO NOTHING RETURNING 1`);
      added += res.rows.length;
    }
    await db.execute(sql`UPDATE gmail_connections SET synced_at=${now.toISOString()}::timestamp, last_error=NULL, alerted_at=NULL WHERE workspace_id=${m.workspace} AND user_id=${m.user} AND email=${email}`);
    return added;
  } catch (e) {
    const message = e instanceof GmailError ? e.message : "Gmail could not be checked. Try again in a minute.";
    await db.execute(sql`UPDATE gmail_connections SET last_error=${message} WHERE workspace_id=${m.workspace} AND user_id=${m.user} AND email=${email}`);
    throw e instanceof GmailError ? e : new GmailError("google", message);
  }
}

/** How many new emails one member's check found. */
export type Found = Member & { found: number };
/** The daily job: every connected mailbox, one failure never stopping the others. */
export async function syncEveryone(db: AppDb): Promise<Found[]> {
  const rows = (await db.execute(sql`SELECT DISTINCT workspace_id, user_id FROM gmail_connections`)).rows as { workspace_id: string; user_id: string }[];
  const all: Found[] = [];
  for (const r of rows) {
    const m = { workspace: r.workspace_id, user: r.user_id };
    all.push({ ...m, found: await syncMember(db, m).catch(() => 0) });
  }
  return all;
}

// The same shop, however the bank or the member wrote the rest of the line. No letters means no key, which matches nothing.
const sameShop = (a: ReturnType<typeof sql>, b: ReturnType<typeof sql>) => sql`(length(${MERCHANT_KEY_SQL(a)}) >= 3 AND ${MERCHANT_KEY_SQL(a)} = ${MERCHANT_KEY_SQL(b)})`;

export async function listEntries(db: AppDb, m: Member): Promise<Entry[]> {
  // An entry under another account only counts when the shop is the same, or when the email's account is unknown.
  const rows = (await db.execute(sql`
    SELECT e.id, e.mailbox, e.kind, e.amount, e.merchant, e.last4, e.account_id, e.on_date::text AS date, e.due::text AS due, e.minimum, e.subject, e.sender, e.status,
      f.name AS match_name, f.date AS match_date, f.account AS match_account,
      e.amount IS NOT NULL AND EXISTS(SELECT 1 FROM email_entries o WHERE o.workspace_id=e.workspace_id AND o.user_id=e.user_id AND o.status='pending' AND o.id<>e.id
        AND o.kind=e.kind AND o.amount=e.amount AND o.on_date=e.on_date AND (o.received_at, o.id) < (e.received_at, e.id)
        AND (o.account_id=e.account_id OR o.account_id IS NULL OR e.account_id IS NULL)
        AND (o.merchant='' OR e.merchant='' OR ${sameShop(sql`o.merchant`, sql`e.merchant`)})) AS repeated
    FROM email_entries e LEFT JOIN LATERAL (
      SELECT * FROM (
        SELECT t.note AS name, t.date::text AS date, a.name AS account, (t.account_id=e.account_id) IS TRUE AS same, abs(t.date - e.on_date) AS away
        FROM transactions t JOIN accounts a ON a.id=t.account_id
        WHERE e.kind IN ('purchase','refund') AND t.workspace_id=e.workspace_id AND t.amount=e.amount AND abs(t.date - e.on_date) <= 3
          AND t.type=(CASE WHEN e.kind='refund' THEN 'income' ELSE 'expense' END)::tx_kind
          AND (t.account_id=e.account_id OR e.account_id IS NULL OR ${sameShop(sql`t.note`, sql`e.merchant`)})
        UNION ALL
        SELECT 'Card payment', t.date::text, a.name, true, abs(t.date - e.on_date)
        FROM transfers t JOIN accounts a ON a.id=t.to_account_id
        WHERE e.kind='payment' AND t.workspace_id=e.workspace_id AND t.amount=e.amount AND abs(t.date - e.on_date) <= 3
          AND (t.to_account_id=e.account_id OR (e.account_id IS NULL AND a.type='card'))
      ) x ORDER BY same DESC, away, date DESC LIMIT 1
    ) f ON true
    WHERE e.workspace_id=${m.workspace} AND e.user_id=${m.user} AND e.status='pending'
    ORDER BY e.on_date DESC, e.received_at DESC LIMIT 200`)).rows as Record<string, unknown>[];
  const entries = rows.map((r): Entry => ({
    id: String(r.id), mailbox: String(r.mailbox), kind: r.kind as Kind, amount: num(r.amount), merchant: String(r.merchant), last4: text(r.last4), accountId: text(r.account_id),
    date: String(r.date), due: text(r.due), minimum: num(r.minimum), subject: String(r.subject), sender: String(r.sender), status: "pending", recorded: r.match_date != null,
    match: r.match_date == null ? null : { name: String(r.match_name ?? ""), date: String(r.match_date), account: String(r.match_account) },
    repeated: Boolean(r.repeated), category: null, ready: false,
  }));
  // A suggestion is a help, never a reason for the list not to load.
  const categories = await suggestForEmails(db, m.workspace, m.user, entries.filter((e) => e.kind === "purchase")).catch((e) => {
    console.error("Category suggestions failed", e instanceof Error ? e.message : e);
    return new Map<string, string>();
  });
  for (const e of entries) {
    e.category = categories.get(e.id) ?? null;
    e.ready = (e.kind === "purchase" || e.kind === "refund") && e.amount !== null && !!e.accountId && !!e.merchant && !e.recorded && !e.repeated;
  }
  return entries;
}

export async function countWaiting(db: AppDb, m: Member): Promise<number> {
  const r = (await db.execute(sql`SELECT count(*)::int AS n FROM email_entries WHERE workspace_id=${m.workspace} AND user_id=${m.user} AND status='pending'`)).rows[0] as { n: number };
  return Number(r.n);
}

export async function pendingKind(db: AppDb, m: Member, id: string): Promise<Kind | null> {
  const r = (await db.execute(sql`SELECT kind FROM email_entries WHERE id=${id} AND workspace_id=${m.workspace} AND user_id=${m.user} AND status='pending'`)).rows[0] as { kind: Kind } | undefined;
  return r?.kind ?? null;
}

export async function decide(db: AppDb, m: Member, id: string, status: "added" | "ignored"): Promise<boolean> {
  const res = await db.execute(sql`UPDATE email_entries SET status=${status}, decided_at=now() WHERE id=${id} AND workspace_id=${m.workspace} AND user_id=${m.user} AND status='pending' RETURNING 1`);
  return res.rows.length > 0;
}
