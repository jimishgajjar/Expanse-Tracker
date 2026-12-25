// The category a waiting purchase most likely belongs to: the member's own shop rules first, then how the shop was filed before.
import { sql } from "drizzle-orm";
import type { AppDb } from "../db";
import { pastCategories } from "../import-category-suggest";
import { currentRules, matchingAlias, type RuleRevision } from "../merchant-rule-model";

type Purchase = { id: string; merchant: string; accountId: string | null };

/** The shop alone: a price in another currency is kept in brackets after it. */
export const shopName = (merchant: string) => merchant.replace(/\s*\([^)]*\)\s*$/, "").trim();

/** Category ids by email id. A shop that was never filed before gets none: nothing is guessed. */
export async function suggestForEmails(db: AppDb, workspace: string, user: string, list: Purchase[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const open = list.map((p) => ({ ...p, shop: shopName(p.merchant) })).filter((p) => p.shop.length >= 2);
  if (!open.length) return found;
  const [versions, categories, past] = await Promise.all([
    db.execute(sql`SELECT account_id, id, version, definition FROM merchant_rule_versions WHERE workspace_id=${workspace} AND kind='expense'`),
    db.execute(sql`SELECT id FROM categories WHERE workspace_id=${workspace} AND kind='expense'`),
    pastCategories(db, workspace, user, open.map((p, line) => ({ line, type: "expense", note: p.shop }))),
  ]);
  const real = new Set(categories.rows.map((c) => String(c.id)));
  const byAccount = new Map<string, RuleRevision[]>();
  for (const v of versions.rows as { account_id: string; id: string; version: number; definition: Omit<RuleRevision, "id" | "version"> }[]) {
    byAccount.set(v.account_id, [...(byAccount.get(v.account_id) ?? []), { ...v.definition, id: v.id, version: Number(v.version) }]);
  }
  const rules = new Map([...byAccount].map(([account, history]) => [account, currentRules(history)]));
  open.forEach((p, line) => {
    const rule = rules.get(p.accountId ?? "")?.find((r) => r.enabled && r.categoryId && real.has(r.categoryId) && matchingAlias(r, p.shop));
    const category = rule?.categoryId ?? past.get(line)?.id;
    if (category) found.set(p.id, category);
  });
  return found;
}
