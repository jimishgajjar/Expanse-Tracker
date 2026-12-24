"use server";

import { sql } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getDb } from "./db";
import { getCurrentUser } from "./session";
import { getActiveRole, getActiveWorkspaceId } from "./workspace";
import { canEditSharedLedger } from "./household-access";
import { comparePeriod, getRange } from "./dates";
import { getSettings } from "./queries";
import { todayIn } from "./regions";

export type MoneyDate = {
  month: string;
  income: number; expense: number; prevIncome: number; prevExpense: number;
  /** While the month is running: its totals up to today, and the same days last month that prev* and movers cover. */
  soFar?: { income: number; expense: number; label: string };
  movers: { name: string; now: number; before: number }[];
  overBudget: { name: string; spent: number; budget: number }[];
  uncategorised: number;
  notes: string;
  agreed: string[];
  lastAgreed: string[];
  updatedBy: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  saved: boolean;
};

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const prevMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
};

/** Everything for one month's money date: what changed, what needs a decision, and the notes. */
export async function loadMoneyDate(month: string): Promise<MoneyDate | null> {
  const m = monthSchema.parse(month);
  const [workspace, user] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
  if (!workspace || !user) return null;
  const db = await getDb();
  const start = `${m}-01`;
  const period = comparePeriod("month", start, todayIn((await getSettings()).timezone));
  const beforeEnd = period?.end ?? start, nowEnd = period?.currentEnd ?? getRange("month", start).end;
  const totals = await db.execute(sql`
    SELECT to_char(date_trunc('month', date), 'YYYY-MM') AS month, type::text AS type, sum(amount)::float8 AS total,
      coalesce(sum(amount) FILTER (WHERE date < ${beforeEnd}::date OR (date >= ${start}::date AND date < ${nowEnd}::date)), 0)::float8 AS compared
    FROM transactions
    WHERE workspace_id = ${workspace} AND date >= (${start}::date - interval '1 month') AND date < (${start}::date + interval '1 month')
      AND EXISTS (SELECT 1 FROM workspace_members WHERE workspace_id = ${workspace} AND user_id = ${user.id})
    GROUP BY 1, 2`);
  const t = (mon: string, type: string, part: "total" | "compared" = "total") =>
    Number((totals.rows as { month: string; type: string; total: number; compared: number }[]).find((r) => r.month === mon && r.type === type)?.[part] ?? 0);
  const movers = await db.execute(sql`
    SELECT c.name, coalesce(sum(t.amount) FILTER (WHERE t.date >= ${start}::date), 0)::float8 AS now,
      coalesce(sum(t.amount) FILTER (WHERE t.date < ${start}::date), 0)::float8 AS before
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.workspace_id = ${workspace} AND t.type = 'expense'
      AND ((t.date >= (${start}::date - interval '1 month') AND t.date < ${beforeEnd}::date) OR (t.date >= ${start}::date AND t.date < ${nowEnd}::date))
    GROUP BY c.name ORDER BY abs(coalesce(sum(t.amount) FILTER (WHERE t.date >= ${start}::date), 0) - coalesce(sum(t.amount) FILTER (WHERE t.date < ${start}::date), 0)) DESC
    LIMIT 4`);
  const over = await db.execute(sql`
    SELECT c.name, b.amount::float8 AS budget, coalesce(sum(t.amount), 0)::float8 AS spent
    FROM budgets b JOIN categories c ON c.id = b.category_id
    LEFT JOIN transactions t ON t.category_id = b.category_id AND t.workspace_id = b.workspace_id AND t.type = 'expense'
      AND t.date >= ${start}::date AND t.date < (${start}::date + interval '1 month')
    WHERE b.workspace_id = ${workspace}
    GROUP BY c.name, b.amount HAVING coalesce(sum(t.amount), 0) > b.amount ORDER BY coalesce(sum(t.amount), 0) - b.amount DESC`);
  const uncategorised = await db.execute(sql`SELECT count(*)::int AS n FROM transactions
    WHERE workspace_id = ${workspace} AND category_id IS NULL AND date >= ${start}::date AND date < (${start}::date + interval '1 month')`);
  let page: { notes: string; agreed: string[]; updatedBy: string | null; updatedAt: string | null } | undefined;
  let lastAgreed: string[] = [];
  try {
    const notes = await db.execute(sql`SELECT d.month, d.notes, d.agreed, coalesce(nullif(u.name, ''), u.email) AS "updatedBy", d.updated_at::text AS "updatedAt"
      FROM money_dates d LEFT JOIN users u ON u.id = d.updated_by
      WHERE d.workspace_id = ${workspace} AND d.month IN (${m}, ${prevMonth(m)})`);
    const rows = notes.rows as { month: string; notes: string; agreed: string[]; updatedBy: string | null; updatedAt: string }[];
    page = rows.find((r) => r.month === m);
    lastAgreed = rows.find((r) => r.month === prevMonth(m))?.agreed ?? [];
  } catch { /* money_dates arrives with migration 0035 */ }
  return {
    month: m,
    income: t(m, "income"), expense: t(m, "expense"), prevIncome: t(prevMonth(m), "income", "compared"), prevExpense: t(prevMonth(m), "expense", "compared"),
    ...(period?.partial ? { soFar: { income: t(m, "income", "compared"), expense: t(m, "expense", "compared"), label: period.label } } : {}),
    movers: (movers.rows as { name: string; now: number; before: number }[]).map((r) => ({ name: r.name, now: Number(r.now), before: Number(r.before) })),
    overBudget: (over.rows as { name: string; spent: number; budget: number }[]).map((r) => ({ name: r.name, spent: Number(r.spent), budget: Number(r.budget) })),
    uncategorised: Number((uncategorised.rows[0] as { n: number } | undefined)?.n ?? 0),
    notes: page?.notes ?? "", agreed: page?.agreed ?? [], lastAgreed,
    updatedBy: page?.updatedBy ?? null, updatedAt: page?.updatedAt ?? null,
    canEdit: canEditSharedLedger(await getActiveRole()),
    saved: !!page,
  };
}

const saveSchema = z.object({
  month: monthSchema,
  notes: z.string().max(4000),
  agreed: z.array(z.string().trim().min(1).max(200)).max(10),
});

export async function saveMoneyDate(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const d = saveSchema.parse(input);
    const [workspace, user] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
    if (!workspace || !user) return { ok: false, error: "You're not signed in." };
    if (!canEditSharedLedger(await getActiveRole())) return { ok: false, error: "You can view this tracker but not change it." };
    const db = await getDb();
    await db.execute(sql`INSERT INTO money_dates(workspace_id, month, notes, agreed, updated_by, updated_at)
      VALUES (${workspace}, ${d.month}, ${d.notes}, ${JSON.stringify(d.agreed)}::jsonb, ${user.id}, now())
      ON CONFLICT (workspace_id, month) DO UPDATE SET notes = excluded.notes, agreed = excluded.agreed, updated_by = excluded.updated_by, updated_at = now()`);
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error && /money_dates/.test(e.message) ? "This needs a database update that hasn't been applied yet." : "Could not save. Check the notes and try again." };
  }
}
