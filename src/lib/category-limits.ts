"use server";

import { and, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db";
import { budgets, categories } from "./db/schema";
import { categoryPostings } from "./category-postings";
import { getRange } from "./dates";
import { getActiveWorkspaceId } from "./workspace";
import type { CategoryLimit } from "./category-limit";

const input = z.object({
  categoryIds: z.array(z.string().min(1).max(128)).min(1).max(20),
  date: z.iso.date(),
  /** The entry being edited, so its old amount is not counted twice. */
  exclude: z.string().max(128).optional(),
});

/** Limits of the given categories, with what is already spent in the month of `date`. Categories without a limit are left out. */
export async function categoryLimits(raw: unknown): Promise<CategoryLimit[]> {
  const parsed = input.safeParse(raw);
  const workspace = parsed.success ? await getActiveWorkspaceId() : null;
  if (!parsed.success || !workspace) return [];
  const { categoryIds, date, exclude } = parsed.data;
  const db = await getDb();
  const rows = await db.select({ categoryId: budgets.categoryId, name: categories.name, limit: budgets.amount })
    .from(budgets).innerJoin(categories, and(eq(categories.id, budgets.categoryId), eq(categories.workspaceId, workspace)))
    .where(and(eq(budgets.workspaceId, workspace), inArray(budgets.categoryId, categoryIds)));
  if (!rows.length) return [];

  const { start, end } = getRange("month", date);
  const p = categoryPostings(db, undefined, true);
  const spent = await db.select({ categoryId: p.categoryId, total: sql<string>`coalesce(sum(${p.amount}), 0)` }).from(p)
    .where(and(eq(p.workspaceId, workspace), eq(p.type, "expense"), gte(p.date, start), lt(p.date, end),
      inArray(p.categoryId, rows.map((r) => r.categoryId)), exclude ? ne(p.id, exclude) : undefined))
    .groupBy(p.categoryId);
  const by = new Map(spent.map((s) => [s.categoryId, Number(s.total)]));
  return rows.map((r) => ({ ...r, limit: Number(r.limit), spent: by.get(r.categoryId) ?? 0 }));
}
