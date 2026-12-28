import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { signInTracker } from "./household-access";

type Membership = { id: string; name: string; ownerId: string };
export type SharedTracker = { id: string; name: string };

/** Of these trackers: which hold nothing the person added, and which they joined in the last two weeks. */
async function lookAt(userId: string, ids: string[]) {
  const db = await getDb();
  // Accounts made together with the tracker are the ones it starts with, so they don't count until one has a balance.
  const { rows } = await db.execute<{ id: string; empty: boolean; joined: string; recent: boolean }>(sql`
    SELECT w.id, m.created_at::text AS joined, m.created_at > now() - interval '14 days' AS recent, NOT (
      EXISTS (SELECT 1 FROM transactions x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM transfers x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM recurring x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM budgets x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM goals x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM splits x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM email_entries x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM gmail_connections x WHERE x.workspace_id=w.id)
      OR EXISTS (SELECT 1 FROM workspace_members x WHERE x.workspace_id=w.id AND x.user_id<>${userId})
      OR EXISTS (SELECT 1 FROM accounts x WHERE x.workspace_id=w.id
        AND (x.initial_balance<>0 OR x.created_at > w.created_at + interval '1 minute'))
    ) AS empty
    FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id AND m.user_id=${userId}
    WHERE w.id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
    ORDER BY m.created_at DESC`);
  return rows;
}

const sharedWith = (userId: string, all: Membership[]) => all.filter((w) => w.ownerId !== userId && !w.id.startsWith("personal:"));

/**
 * The tracker to open at sign-in: the person's own, unless nothing was ever added to it and somebody
 * shared theirs. Then the newest shared one opens, or they would only see an empty page.
 */
export async function trackerAtSignIn(userId: string, all: Membership[]): Promise<string | null> {
  const own = signInTracker(all, userId);
  const shared = sharedWith(userId, all);
  if (!own || !shared.length || shared.some((w) => w.id === own)) return own;
  const rows = await lookAt(userId, [own, ...shared.map((w) => w.id)]).catch(() => []); // never in the way of signing in
  if (!rows.find((r) => r.id === own)?.empty) return own;
  return rows.find((r) => r.id !== own)?.id ?? own;
}

/** A shared tracker worth pointing out while the person looks at their own: newly shared, or theirs is empty. */
export async function sharedToOpen(userId: string, activeId: string, all: Membership[]): Promise<SharedTracker | null> {
  const shared = sharedWith(userId, all);
  if (!shared.length || !all.some((w) => w.id === activeId && w.ownerId === userId)) return null;
  const rows = await lookAt(userId, [activeId, ...shared.map((w) => w.id)]).catch(() => []);
  const newest = rows.find((r) => r.id !== activeId);
  if (!newest || !(newest.recent || rows.find((r) => r.id === activeId)?.empty)) return null;
  const found = shared.find((w) => w.id === newest.id)!;
  return { id: found.id, name: found.name };
}
