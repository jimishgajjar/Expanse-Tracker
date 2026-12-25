"use server";

import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { getActiveRole, getActiveWorkspaceId } from "./workspace";
import { canEditSharedLedger } from "./household-access";
import { trackerToday } from "./queries";
import { findRegularPayments, type ExistingRule, type LedgerEntry, type RegularPayment } from "./regular-payments";
import { findPriceRises, findUnusual, type PriceRise, type Unusual, type WatchEntry } from "./watch";

/** Suggestions are only for people who can act on them. Read-only: nothing here writes. */
async function editableWorkspace() {
  const workspace = await getActiveWorkspaceId();
  if (!workspace || !canEditSharedLedger(await getActiveRole())) return null;
  return workspace;
}

/** Payments that repeat on a schedule but are not yet a subscription or bill. */
export async function regularPaymentSuggestions(): Promise<RegularPayment[]> {
  const workspace = await editableWorkspace();
  if (!workspace) return [];
  const db = await getDb();
  const [entries, rules] = await Promise.all([
    db.execute(sql`SELECT type::text AS type, note, amount::float8 AS amount, date::text AS date,
        account_id AS "accountId", category_id AS "categoryId"
      FROM transactions WHERE workspace_id = ${workspace} AND date >= current_date - 400 AND account_id IS NOT NULL`),
    db.execute(sql`SELECT type::text AS type, note, amount::float8 AS amount, account_id AS "accountId", frequency
      FROM recurring WHERE workspace_id = ${workspace}`),
  ]);
  return findRegularPayments(
    (entries.rows as LedgerEntry[]).map((r) => ({ ...r, amount: Number(r.amount) })),
    (rules.rows as ExistingRule[]).map((r) => ({ ...r, amount: Number(r.amount) })),
    await trackerToday(),
  );
}

export type TransferPair = {
  amount: number;
  out: { id: string; note: string; date: string; accountId: string };
  into: { id: string; note: string; date: string; accountId: string };
};

/**
 * Money that left one of the household's accounts and arrived in another within three days
 * for exactly the same amount, recorded as spending plus income instead of a transfer.
 * Each entry appears in at most one pair, closest dates first.
 */
export async function transferSuggestions(): Promise<TransferPair[]> {
  const workspace = await editableWorkspace();
  if (!workspace) return [];
  const db = await getDb();
  const res = await db.execute(sql`
    SELECT o.amount::float8 AS amount,
      o.id AS "outId", o.note AS "outNote", o.date::text AS "outDate", o.account_id AS "outAccount",
      i.id AS "inId", i.note AS "inNote", i.date::text AS "inDate", i.account_id AS "inAccount"
    FROM transactions o
    JOIN transactions i ON i.workspace_id = o.workspace_id AND i.type = 'income' AND i.amount = o.amount
      AND i.account_id IS NOT NULL AND i.account_id <> o.account_id AND abs(i.date - o.date) <= 3
    WHERE o.workspace_id = ${workspace} AND o.type = 'expense' AND o.account_id IS NOT NULL
      AND o.date >= current_date - 365
    ORDER BY abs(i.date - o.date), o.date DESC
    LIMIT 60`);
  const used = new Set<string>();
  const pairs: TransferPair[] = [];
  for (const r of res.rows as Record<string, string | number>[]) {
    const outId = String(r.outId), inId = String(r.inId);
    if (used.has(outId) || used.has(inId)) continue;
    used.add(outId); used.add(inId);
    pairs.push({
      amount: Number(r.amount),
      out: { id: outId, note: String(r.outNote ?? ""), date: String(r.outDate), accountId: String(r.outAccount) },
      into: { id: inId, note: String(r.inNote ?? ""), date: String(r.inDate), accountId: String(r.inAccount) },
    });
  }
  return pairs.sort((a, b) => b.out.date.localeCompare(a.out.date)).slice(0, 10);
}

/** Price rises on regular payments, and recent charges worth a second look. Read-only. */
export async function watchList(): Promise<{ rises: PriceRise[]; unusual: Unusual[] }> {
  const workspace = await editableWorkspace();
  if (!workspace) return { rises: [], unusual: [] };
  const db = await getDb();
  const res = await db.execute(sql`SELECT id, type::text AS type, note, amount::float8 AS amount, date::text AS date, account_id AS "accountId"
    FROM transactions WHERE workspace_id = ${workspace} AND date >= current_date - 400`);
  const entries = (res.rows as WatchEntry[]).map((r) => ({ ...r, amount: Number(r.amount) }));
  const today = await trackerToday();
  return { rises: findPriceRises(entries, today), unusual: findUnusual(entries, today) };
}
