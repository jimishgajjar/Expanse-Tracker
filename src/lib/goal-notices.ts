import type { HouseholdDb } from "./household-db";
import { goalPlan } from "./goal-plan";
import { goalProgressSelect } from "./goal-progress";
import type { PaydayStep } from "./goal-pace";
import { regionOf, todayIn } from "./regions";
import type { EmailRow } from "./email-template";

export type PaydayNotice = { workspace: string; steps: PaydayStep[] };

/**
 * Pay that arrived and still has nothing set aside from it, for trackers where somebody asked to be told.
 * Each pay is claimed before it is returned, so it is only ever told about once.
 */
export async function claimPaydayNotices(db: HouseholdDb, now = new Date()): Promise<{ notices: PaydayNotice[]; failed: number }> {
  const { rows } = await db.query<{ id: string; owner: string; timezone: string | null; country: string | null }>(`
    SELECT w.id,w.owner_id AS owner,s.timezone,s.country FROM workspaces w LEFT JOIN app_settings s ON s.workspace_id=w.id
    WHERE w.id NOT LIKE 'personal:%' AND EXISTS (SELECT 1 FROM goals g WHERE g.workspace_id=w.id AND g.deadline IS NOT NULL)
      AND EXISTS (SELECT 1 FROM notification_preferences p WHERE p.workspace_id=w.id AND p.topic='payday')`);
  const notices: PaydayNotice[] = [];
  let failed = 0;
  for (const w of rows) {
    try {
      const plan = await goalPlan(db, { workspace: w.id, actor: w.owner }, todayIn(w.timezone ?? regionOf(w.country)?.timezone, now));
      const steps: PaydayStep[] = [];
      for (const step of plan.steps) {
        const claimed = await db.query(`INSERT INTO user_preferences(user_id,key,value) VALUES($1,$2,to_jsonb($3::text))
          ON CONFLICT (user_id,key) DO UPDATE SET value=excluded.value,updated_at=now()
          WHERE user_preferences.value#>>'{}' < $3 RETURNING key`, [w.owner, `pay-told:${w.id}:${step.account}`, step.date]);
        if (claimed.rows.length) steps.push(step);
      }
      if (steps.length) notices.push({ workspace: w.id, steps });
    } catch (error) {
      // One tracker that can't be read must not keep the others from hearing about their pay.
      console.error("[payday] Could not check a tracker.", error instanceof Error ? error.name : "");
      failed++;
    }
  }
  return { notices, failed };
}

const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The goal part of the monthly email: how far, what was set aside in that month, and whether each goal is on track. */
export async function goalDigestRows(db: HouseholdDb, o: {
  workspace: string; owner: string; today: string; start: string; end: string; money: (n: number) => string; cut: string | null;
}): Promise<EmailRow[]> {
  const plan = await goalPlan(db, { workspace: o.workspace, actor: o.owner }, o.today);
  if (!plan.paces.length) return [];
  const { rows } = await db.query<{ id: string; name: string; target_amount: string; confirmed: string; deadline: string | null }>(
    `${goalProgressSelect} WHERE g.workspace_id=$1 ORDER BY g.deadline NULLS LAST,g.name`, [o.workspace]);
  const moved = Number((await db.query<{ total: string }>(`SELECT coalesce(sum(delta),0)::text AS total FROM goal_reservations
    WHERE workspace_id=$1 AND created_at>=$2::date AND created_at<$3::date`, [o.workspace, o.start, o.end])).rows[0].total);
  const out: EmailRow[] = [{ label: moved < 0 ? "Taken back from goals" : "Set aside for goals", value: o.money(Math.abs(moved)) }];
  const paces = new Map(plan.paces.map((p) => [p.goal, p]));
  for (const g of rows.slice(0, 3)) {
    const target = Number(g.target_amount), saved = Number(g.confirmed), pace = paces.get(g.id);
    out.push({ label: g.name, value: `${o.money(saved)} of ${o.money(target)} (${target > 0 ? Math.min(100, Math.floor((saved / target) * 100)) : 0}%)` });
    const state = pace?.status === "done" ? "Reached" : pace?.status === "late" ? `Target date ${day(g.deadline!)} has passed`
      : pace?.status === "on" ? `On track for ${day(g.deadline!)}` : pace?.status === "short" ? `${o.money(pace.short)} a month short for ${day(g.deadline!)}` : null;
    if (state) out.push({ label: "", value: state });
  }
  if (o.cut && plan.paces.some((p) => p.status === "short")) out.push({ label: "Where to cut back", value: o.cut });
  return out;
}

/** The category that went furthest over its limit or, when all kept to theirs, the one that grew most since the month before. */
export function whereToCut(spent: Map<string, number>, before: Map<string, number>, limits: Map<string, number>, name: (id: string) => string, money: (n: number) => string): string | null {
  const most = (list: [string, number][]) => list.filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1])[0];
  const over = most([...limits].map(([id, limit]) => [id, (spent.get(id) ?? 0) - limit]));
  if (over) return `${name(over[0])}, ${money(over[1])} over its limit`;
  // A category with no spending the month before may simply be new or yearly, so it isn't called growth.
  const grew = most([...spent].filter(([id]) => before.get(id)).map(([id, n]) => [id, n - before.get(id)!]));
  return grew ? `${name(grew[0])}, ${money(grew[1])} more than the month before` : null;
}
