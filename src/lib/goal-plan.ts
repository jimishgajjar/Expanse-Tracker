import type { HouseholdDb } from "./household-db";
import { eligibleCash } from "./cash-eligibility";
import { goalProgressSelect } from "./goal-progress";
import { netBudgetExpenses } from "./net-budget-expenses";
import { authorizePlanning, funding, type PlanningScope } from "./monthly-planning";
import { goalPaces, paydaySteps, regularPay, type GoalInput, type GoalPace, type PaydayStep, type PayRow } from "./goal-pace";

export type GoalPlan = {
  paces: GoalPace[]; steps: PaydayStep[];
  /** Where the on-track answer comes from. Null when there is no regular pay or spending to go on. */
  basis: { pay: number; spending: number; spare: number; from: "limits" | "average" } | null;
  accounts: { id: string; name: string; free: number; reserved: number }[];
  held: { goal: string; account: string; amount: number }[];
  canEdit: boolean;
};
/** With this many category limits, the limits are treated as the household's spending plan. */
const ENOUGH_LIMITS = 5;

export async function goalPlan(db: HouseholdDb, s: PlanningScope, day: string): Promise<GoalPlan> {
  return db.transaction(async (tx) => {
    await authorizePlanning(tx, s, false);
    const ws = s.workspace;
    const rows = (await tx.query<{ id: string; name: string; target_amount: string; confirmed: string; deadline: string | null }>(
      `${goalProgressSelect} WHERE g.workspace_id=$1`, [ws])).rows;
    const goals: GoalInput[] = rows.map((g) => ({ id: g.id, name: g.name, target: Number(g.target_amount), saved: Number(g.confirmed), deadline: g.deadline }));
    const income = (await tx.query<Omit<PayRow, "amount"> & { amount: string }>(
      `SELECT t.id,t.account_id AS account,a.name AS "accountName",coalesce(t.category_id,'') AS category,t.date::text AS date,t.amount::text AS amount
       FROM transactions t JOIN accounts a ON a.id=t.account_id AND a.workspace_id=t.workspace_id
       WHERE t.workspace_id=$1 AND t.type='income' AND t.date>$2::date-120 AND t.date<=$2 AND ${eligibleCash}
         AND NOT EXISTS (SELECT 1 FROM refund_links r WHERE r.workspace_id=$1 AND r.credit_id=t.id)
       ORDER BY t.date,t.id`, [ws, day])).rows;
    const pays = regularPay(income.map((r) => ({ ...r, amount: Number(r.amount) })), day);
    const limits = (await tx.query<{ n: number; total: string }>("SELECT count(*)::int AS n,coalesce(sum(amount),0)::text AS total FROM budgets WHERE workspace_id=$1", [ws])).rows[0];
    let spending: number | null = null;
    const from = limits.n >= ENOUGH_LIMITS ? "limits" as const : "average" as const;
    if (from === "limits") spending = Number(limits.total);
    else {
      const past = (await tx.query<{ months: number; total: string }>(`SELECT count(DISTINCT date_trunc('month',t.date))::int AS months,coalesce(sum(t.amount),0)::text AS total
        FROM ${netBudgetExpenses} t WHERE t.workspace_id=$1 AND t.type='expense'
          AND t.date>=date_trunc('month',$2::date)-interval '3 months' AND t.date<date_trunc('month',$2::date)`, [ws, day])).rows[0];
      if (past.months) spending = Number(past.total) / past.months;
    }
    const pay = pays.reduce((n, p) => n + p.perMonth, 0);
    const basis = pay && spending !== null ? { pay, spending, spare: pay - spending, from } : null;
    const cash = await funding(tx, ws, day);
    const held = (await tx.query<{ goal: string; account: string; amount: string }>(`SELECT goal_id AS goal,account_id AS account,sum(delta)::text AS amount
      FROM goal_reservations WHERE workspace_id=$1 GROUP BY goal_id,account_id HAVING sum(delta)>0`, [ws])).rows;
    const latest = new Map((await tx.query<{ account: string; day: string }>(`SELECT account_id AS account,max(created_at)::date::text AS day
      FROM goal_reservations WHERE workspace_id=$1 AND delta>0 GROUP BY account_id`, [ws])).rows.map((r) => [r.account, r.day]));
    const member = (await tx.query<{ role: string }>("SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2", [ws, s.actor])).rows[0];
    const canEdit = member?.role === "owner" || member?.role === "member";
    const usable = cash.filter((a) => a.eligible);
    return {
      paces: goalPaces(goals, day, basis?.spare ?? null), basis, canEdit,
      steps: canEdit ? paydaySteps(pays, goals, day, usable.map((a) => ({ id: a.id, free: Number(a.free), lastSetAside: latest.get(a.id) ?? null }))) : [],
      accounts: usable.map((a) => ({ id: a.id, name: a.name, free: Number(a.free), reserved: Number(a.reserved) })),
      held: held.map((h) => ({ ...h, amount: Number(h.amount) })),
    };
  });
}
