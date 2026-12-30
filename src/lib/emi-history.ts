import { and, asc, between, eq, lt } from "drizzle-orm";
import type { AppDb } from "./db";
import { transactions } from "./db/schema";
import { planName } from "./emi";

export type PastPayments = { count: number; first: string; last: string };

/** Payments of this plan already recorded, so "already paid" doesn't have to be counted by hand. */
export async function pastPayments(db: AppDb, workspace: string, plan: { accountId: string; amount: number; note: string; before: string }): Promise<PastPayments | null> {
  const name = planName(plan.note);
  if (!name) return null;
  const rows = await db.select({ date: transactions.date, note: transactions.note }).from(transactions)
    .where(and(eq(transactions.workspaceId, workspace), eq(transactions.accountId, plan.accountId), eq(transactions.type, "expense"),
      // A payment worked out from the interest can be a few cents off the real one.
      between(transactions.amount, (plan.amount * 0.99).toFixed(2), (plan.amount * 1.01).toFixed(2)), lt(transactions.date, plan.before))).orderBy(asc(transactions.date));
  const mine = rows.filter((r) => planName(r.note ?? "") === name);
  return mine.length ? { count: mine.length, first: mine[0].date, last: mine[mine.length - 1].date } : null;
}
