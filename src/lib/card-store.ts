import { sql } from "drizzle-orm";
import type { AppDb } from "./db";
import { cardStatus, lastClose, type CardRow } from "./cards";
import { todayIn } from "./regions";

export type Scope = { workspace: string; actor: string };
export type CardInput = { name: string; last4: string | null; limit: number | null; statementDay: number | null; dueDay: number | null; bank: string | null; network: string | null; holder: string | null; apr?: number | null; cashbackRate?: number | null };

const writer = (s: Scope) => sql`writer AS MATERIALIZED (
  SELECT 1 FROM workspace_members WHERE workspace_id=${s.workspace} AND user_id=${s.actor} AND role IN ('owner','member') FOR SHARE)`;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const text = (v: unknown) => (v === null || v === undefined ? null : String(v));
const money = (n: number | null) => sql`${n === null ? null : String(n)}::numeric`;
const cents = (n: number) => Math.round(n * 100) / 100 || 0;

export async function listCards(db: AppDb, s: Scope, today: string): Promise<CardRow[]> {
  const base = await db.execute(sql`
    SELECT a.id, a.name, a.icon, a.color, a.initial_balance AS initial, d.last4, d.credit_limit AS "limit", d.statement_day AS "statementDay",
      d.due_day AS "dueDay", d.opened_on::text AS "openedOn", d.statement_date::text AS "statementDate", d.statement_amount AS "statementAmount", d.statement_due::text AS "statementDue", d.bank, d.network, d.holder,
      d.statement_minimum AS "statementMinimum", d.apr, d.cashback_rate AS "cashbackRate"
    FROM accounts a LEFT JOIN card_details d ON d.account_id=a.id AND d.workspace_id=a.workspace_id
    WHERE a.workspace_id=${s.workspace} AND a.type='card' AND NOT a.archived
      AND EXISTS (SELECT 1 FROM workspace_members WHERE workspace_id=${s.workspace} AND user_id=${s.actor})
    ORDER BY a.created_at, a.id`);
  return Promise.all((base.rows as Record<string, unknown>[]).map(async (r) => {
    const statementDay = num(r.statementDay);
    const close = statementDay ? lastClose(today, statementDay) : "9999-12-31";
    // delta is signed the way an account balance is: money in is positive, purchases are negative.
    const moved = await db.execute(sql`
      SELECT coalesce(sum(delta),0) AS total, coalesce(sum(delta) FILTER (WHERE date <= ${close}::date),0) AS until,
        coalesce(sum(delta) FILTER (WHERE delta > 0 AND date > ${close}::date),0) AS credits
      FROM (
        SELECT date, CASE WHEN type='income' THEN amount ELSE -amount END AS delta FROM transactions WHERE workspace_id=${s.workspace} AND account_id=${String(r.id)}
        UNION ALL SELECT date, amount FROM transfers WHERE workspace_id=${s.workspace} AND to_account_id=${String(r.id)}
        UNION ALL SELECT date, -amount FROM transfers WHERE workspace_id=${s.workspace} AND from_account_id=${String(r.id)}) x`);
    const m = moved.rows[0] as Record<string, unknown>;
    const initial = Number(r.initial);
    return {
      id: String(r.id), name: String(r.name), icon: String(r.icon), color: String(r.color),
      bank: text(r.bank), network: text(r.network), holder: text(r.holder),
      owed: cents(-(initial + Number(m.total))), last4: text(r.last4), limit: num(r.limit), statementDay, dueDay: num(r.dueDay),
      openedOn: text(r.openedOn), statementDate: text(r.statementDate), statementAmount: num(r.statementAmount), statementDue: text(r.statementDue),
      statementMinimum: num(r.statementMinimum), apr: num(r.apr), cashbackRate: num(r.cashbackRate),
      owedAtClose: statementDay ? cents(-(initial + Number(m.until))) : null,
      creditsSince: statementDay ? cents(Number(m.credits)) : null,
    };
  }));
}

/** A new card is an account that starts below zero by what is owed. One statement: all or nothing. */
export async function createCard(db: AppDb, s: Scope, id: string, d: CardInput, owed: number, today: string): Promise<boolean> {
  const res = await db.execute(sql`
    WITH ${writer(s)}, acc AS (
      INSERT INTO accounts(id, workspace_id, name, type, icon, color, initial_balance)
      SELECT ${id}::text, ${s.workspace}::text, ${d.name}::text, 'card', 'credit-card', '#b23a2e', ${money(cents(-owed))} FROM writer
      ON CONFLICT (id) DO NOTHING RETURNING id)
    INSERT INTO card_details(account_id, workspace_id, last4, credit_limit, statement_day, due_day, opened_on, bank, network, holder, apr, cashback_rate)
    SELECT acc.id, ${s.workspace}::text, ${d.last4}::text, ${money(d.limit)}, ${d.statementDay}::int, ${d.dueDay}::int, ${today}::date, ${d.bank}::text, ${d.network}::text, ${d.holder}::text, ${money(d.apr ?? null)}, ${money(d.cashbackRate ?? null)} FROM acc
    RETURNING 1`);
  if (res.rows.length) return true;
  // A retry of the same request: already saved.
  const again = await db.execute(sql`SELECT 1 FROM card_details d JOIN workspace_members m ON m.workspace_id=d.workspace_id AND m.user_id=${s.actor}
    WHERE d.account_id=${id} AND d.workspace_id=${s.workspace} AND m.role IN ('owner','member')`);
  return again.rows.length > 0;
}

/** Change the name and details only. The card's balance is never touched here. */
export async function updateCard(db: AppDb, s: Scope, id: string, d: CardInput, today: string): Promise<boolean> {
  const res = await db.execute(sql`
    WITH ${writer(s)}, acc AS (
      UPDATE accounts SET name=${d.name} FROM writer WHERE id=${id} AND workspace_id=${s.workspace} AND type='card' RETURNING accounts.id)
    INSERT INTO card_details(account_id, workspace_id, last4, credit_limit, statement_day, due_day, opened_on, bank, network, holder, apr, cashback_rate)
    SELECT acc.id, ${s.workspace}::text, ${d.last4}::text, ${money(d.limit)}, ${d.statementDay}::int, ${d.dueDay}::int, ${today}::date, ${d.bank}::text, ${d.network}::text, ${d.holder}::text, ${money(d.apr ?? null)}, ${money(d.cashbackRate ?? null)} FROM acc
    ON CONFLICT (account_id) DO UPDATE SET last4=excluded.last4, credit_limit=excluded.credit_limit,
      statement_day=excluded.statement_day, due_day=excluded.due_day,
      bank=excluded.bank, network=excluded.network, holder=excluded.holder, apr=excluded.apr, cashback_rate=excluded.cashback_rate, updated_at=now()
    RETURNING 1`);
  return res.rows.length > 0;
}

/** Remember what the bank's statement says, to compare with what is recorded. Changes no entry. */
export async function saveStatement(db: AppDb, s: Scope, id: string, date: string, amount: number, due: string | null = null, minimum: number | null = null): Promise<boolean> {
  const res = await db.execute(sql`
    WITH ${writer(s)} UPDATE card_details SET statement_date=${date}::date, statement_amount=${money(amount)}, statement_due=${due}::date, statement_minimum=${money(minimum)}, updated_at=now()
    FROM writer WHERE account_id=${id} AND workspace_id=${s.workspace} RETURNING 1`);
  return res.rows.length > 0;
}

/** Paying a card is a transfer, never spending. The request id makes a retry harmless. */
export async function payCard(db: AppDb, s: Scope, p: { id: string; card: string; from: string; amount: number; date: string }): Promise<boolean> {
  const res = await db.execute(sql`
    WITH ${writer(s)}
    INSERT INTO transfers(id, workspace_id, from_account_id, to_account_id, amount, date, note)
    SELECT ${p.id}::text, ${s.workspace}::text, f.id, c.id, ${money(p.amount)}, ${p.date}::date, left('Card payment · ' || c.name, 200)
    FROM writer, accounts c, accounts f
    WHERE c.id=${p.card} AND c.workspace_id=${s.workspace} AND c.type='card' AND NOT c.archived
      AND f.id=${p.from} AND f.workspace_id=${s.workspace} AND f.type<>'card' AND NOT f.archived
    ON CONFLICT (id) DO NOTHING RETURNING 1`);
  if (res.rows.length) return true;
  const same = await db.execute(sql`SELECT 1 FROM transfers t JOIN workspace_members m ON m.workspace_id=t.workspace_id AND m.user_id=${s.actor}
    WHERE t.id=${p.id} AND t.workspace_id=${s.workspace} AND m.role IN ('owner','member')
      AND t.to_account_id=${p.card} AND t.from_account_id=${p.from} AND t.amount=${money(p.amount)} AND t.date=${p.date}::date`);
  return same.rows.length > 0;
}

export type CardReminder = { workspace: string; id: string; name: string } & ({ kind: "bill"; close: string } | { kind: "due"; due: string; remaining: number; days: number });

/**
 * What to remind about today. A new bill: once, in the week after the statement day, until its
 * total is entered. A payment: 3 days before the due date, on the day, and once when late.
 * Each one is claimed as it is returned, so running this again the same day returns nothing.
 */
/** With `listeners`, trackers where nobody has turned the reminder on are left unclaimed, so a
 *  person who turns it on a day later still hears about a bill that is coming up. */
export async function claimCardReminders(db: AppDb, when: string | Date, listeners = false): Promise<CardReminder[]> {
  const found = await db.execute(sql`
    SELECT DISTINCT a.workspace_id AS workspace, w.owner_id AS owner, s.timezone AS zone FROM accounts a
    JOIN card_details d ON d.account_id=a.id AND d.workspace_id=a.workspace_id JOIN workspaces w ON w.id=a.workspace_id
    LEFT JOIN app_settings s ON s.workspace_id=a.workspace_id
    WHERE a.type='card' AND NOT a.archived AND d.statement_day IS NOT NULL
      ${listeners ? sql`AND EXISTS (SELECT 1 FROM notification_preferences p WHERE p.workspace_id=a.workspace_id AND p.topic='upcoming')` : sql``}`);
  const out: CardReminder[] = [];
  for (const row of found.rows as { workspace: string; owner: string; zone: string | null }[]) {
    // A date is used as given; a moment becomes the date in the tracker's own time zone.
    const today = typeof when === "string" ? when : todayIn(row.zone, when);
    for (const c of await listCards(db, { workspace: row.workspace, actor: row.owner }, today)) {
      const s = cardStatus(c, today);
      const age = s.close ? Math.round((Date.parse(today) - Date.parse(s.close)) / 86_400_000) : 0;
      if (s.close && !s.entered && age >= 1 && age <= 7) {
        const first = await db.execute(sql`
          UPDATE card_details SET last_reminder=${`${s.close}:0`}
          WHERE account_id=${c.id} AND workspace_id=${row.workspace} AND (last_reminder IS NULL OR left(last_reminder, 10) < ${s.close})
          RETURNING 1`);
        if (first.rows.length) out.push({ workspace: row.workspace, id: c.id, name: c.name, kind: "bill", close: s.close });
      }
      if (!s.due || !s.remaining) continue;
      const days = Math.round((Date.parse(s.due) - Date.parse(today)) / 86_400_000);
      const stage = days < 0 ? 3 : days === 0 ? 2 : days <= 3 ? 1 : 0;
      if (!stage) continue;
      // Only if this bill has had no reminder at this stage or a later one.
      const claimed = await db.execute(sql`
        UPDATE card_details SET last_reminder=${`${s.due}:${stage}`}
        WHERE account_id=${c.id} AND workspace_id=${row.workspace}
          AND (last_reminder IS NULL OR left(last_reminder, 10) <> ${s.due} OR right(last_reminder, 1)::int < ${stage})
        RETURNING 1`);
      if (claimed.rows.length) out.push({ workspace: row.workspace, id: c.id, name: c.name, kind: "due", due: s.due, remaining: s.remaining, days });
    }
  }
  return out;
}
