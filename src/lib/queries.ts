import {advanceRecurringDate,dueDayOf} from "./recurring-date";
import { getHouseholdDb } from "./household-db";
import { listReimbursements, type SettlementRow } from "./reimbursements";
import {goalProgressSelect} from "./goal-progress";
import { hostedHouseholdEnabled } from "./household-features";
import {categoryPostings,allocationsFor} from "./category-postings";
import {merchantRulesEnabled} from "./merchant-rule-feature";
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { addMonths, differenceInCalendarDays, format, parseISO } from "date-fns";
import { postRecurringOccurrences } from "./recurring-posting";
import { getDb } from "./db";
import { accounts, appSettings, budgets, categories, goals, invitations, notificationPreferences, recurring, splits, tags, transactionTags, transactions, transfers, users, workspaceMembers, workspaces } from "./db/schema";
import { CURRENCIES, DEFAULT_CURRENCY_CODE, findCurrencyByCode } from "./currencies";
import { comparePeriod, getRange, todayISO, type RangeType } from "./dates";
import { countryOfCurrency } from "./card-look";
import { regionOf, todayIn, validTimezone } from "./regions";
import { getActiveWorkspaceId } from "./workspace";
import { householdRoles, isPersonalLedger } from "./household-access";
import { cache } from "react";
import { getCurrentUser } from "./session";
import { computeBalances } from "./split-math";
import { notifyWorkspace, type Notice } from "./notify";

export type AccountDTO = {
  id: string; name: string; type: string; icon: string; color: string;
  initialBalance: number; income: number; expense: number; balance: number; archived: boolean;
};
export type CategoryDTO = { id: string; name: string; kind: "income" | "expense"; icon: string; color: string };
export type RefDTO = { name: string; icon: string; color: string } | null;
export type TagRef = { id: string; name: string; color: string };
export type TagDTO = { id: string; name: string; color: string; count: number };
export type TransactionDTO = {
  revision?: string;
  allocations?: import("./purchase-allocation").Allocation[]; receiptAmount?: number;
  id: string; type: "income" | "expense"; amount: number; date: string; note: string;
  accountId: string | null; categoryId: string | null; account: RefDTO; category: RefDTO;
  createdByName: string | null; tags: TagRef[];
};
export type TransferDTO = { id: string; amount: number; date: string; note: string; fromAccountId: string; toAccountId: string };
export type RecurringDTO = {
  id: string; type: "income" | "expense"; amount: number; note: string;
  accountId: string | null; categoryId: string | null; frequency: string; nextDate: string;
  endDate: string | null; maxOccurrences: number | null; occurrenceCount: number;
  alertsEnabled: boolean; remindDaysBefore: number;
  commitmentType: string; autoPost: boolean; totalAmount: number | null;
  /** The amount an EMI pays off and its yearly interest in percent, when known. */
  principal?: number | null; interestRate?: number | null;
  /** The real due day, 29 to 31, while a shorter month moves the next date. */
  dueDay?: number | null;
  priceHistory: { amount: number; at: string }[];
  tags?: TagRef[];
};
/** `country` is the chosen one, or the currency's when none is chosen; `chosenCountry` is only what was chosen. */
export type SettingsDTO = { currencyCode: string; currency: string; locale: string; country: string | null; chosenCountry: string | null; timezone: string | null };
export type BudgetProgressDTO = { categoryId: string; name: string; icon: string; color: string; budget: number; spent: number };
export type NetWorthPoint = { key: string; value: number };
export type MemberDTO = { id: string; email: string; name: string; role: string };
export type GoalDTO = { id: string; name: string; targetAmount: number; savedAmount: number; openingProgress?:number; reserved?:number; outside?:number; openingReviewed?:boolean; deadline: string | null; color: string;
  /** Net amount each person added (from migration 0035 on; earlier money is not attributed). */
  byPerson?: { name: string; amount: number }[] };

export async function getCategories(): Promise<CategoryDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const rows = await db.select().from(categories).where(eq(categories.workspaceId, wid)).orderBy(asc(categories.name));
  return rows.map((c) => ({ id: c.id, name: c.name, kind: c.kind, icon: c.icon, color: c.color }));
}

/** Accounts with current balance = initial + income − expense + transfers. */
export async function getAccountsWithBalances(): Promise<AccountDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const [accs, agg, xfers] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.workspaceId, wid)).orderBy(asc(accounts.createdAt)),
    db.select({ accountId: transactions.accountId, type: transactions.type, total: sql<string>`coalesce(sum(${transactions.amount}), 0)` })
      .from(transactions)
      .where(eq(transactions.workspaceId, wid))
      .groupBy(transactions.accountId, transactions.type),
    db.select({ from: transfers.fromAccountId, to: transfers.toAccountId, amount: sql<string>`sum(${transfers.amount})` })
      .from(transfers).where(eq(transfers.workspaceId, wid)).groupBy(transfers.fromAccountId, transfers.toAccountId),
  ]);

  const byId: Record<string, { income: number; expense: number }> = {};
  for (const r of agg) {
    if (!r.accountId) continue;
    (byId[r.accountId] ??= { income: 0, expense: 0 })[r.type] += Number(r.total ?? 0);
  }
  const transferNet: Record<string, number> = {};
  for (const x of xfers) {
    const amt = Number(x.amount);
    transferNet[x.from] = (transferNet[x.from] ?? 0) - amt;
    transferNet[x.to] = (transferNet[x.to] ?? 0) + amt;
  }

  return accs.map((a) => {
    const m = byId[a.id] ?? { income: 0, expense: 0 };
    const initialBalance = Number(a.initialBalance);
    return {
      id: a.id, name: a.name, type: a.type, icon: a.icon, color: a.color,
      initialBalance, income: m.income, expense: m.expense,
      balance: initialBalance + m.income - m.expense + (transferNet[a.id] ?? 0),
      archived: a.archived,
    };
  });
}

export async function getTransfersInRange(start: string, end: string): Promise<TransferDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const source = alias(accounts,"transfer_source"), destination = alias(accounts,"transfer_destination");
  const rows = await db
    .select({id:transfers.id,amount:transfers.amount,date:transfers.date,note:transfers.note,
      fromAccountId:source.id,toAccountId:destination.id})
    .from(transfers)
    .leftJoin(source,and(eq(source.id,transfers.fromAccountId),eq(source.workspaceId,wid)))
    .leftJoin(destination,and(eq(destination.id,transfers.toAccountId),eq(destination.workspaceId,wid)))
    .where(and(eq(transfers.workspaceId, wid), gte(transfers.date, start), lt(transfers.date, end)))
    .orderBy(desc(transfers.date), desc(transfers.createdAt));
  return rows.map(r => ({...r,amount:Number(r.amount),fromAccountId:r.fromAccountId ?? "",toAccountId:r.toAccountId ?? ""}));
}

// ── recurring ────────────────────────────────────────────

type RecurringRow = typeof recurring.$inferSelect;

async function workspaceSymbol(db: Awaited<ReturnType<typeof getDb>>, cache: Map<string, string>, wsId: string): Promise<string> {
  const hit = cache.get(wsId);
  if (hit) return hit;
  const [s] = await db.select({ code: appSettings.currencyCode }).from(appSettings).where(eq(appSettings.workspaceId, wsId)).limit(1);
  const sym = (findCurrencyByCode(s?.code ?? DEFAULT_CURRENCY_CODE) ?? CURRENCIES[0]).symbol;
  cache.set(wsId, sym);
  return sym;
}

/** Resolve an account/category name by id, cached, for alert email details. */
async function lookupName(db: Awaited<ReturnType<typeof getDb>>, cache: Map<string, string>, workspace: string, id: string | null, kind: "account" | "category"): Promise<string | null> {
  if (!id) return null;
  const key = `${workspace}:${kind}:${id}`;
  if (cache.has(key)) return cache.get(key) || null;
  const t = kind === "account" ? accounts : categories;
  const [row] = await db.select({ name: t.name }).from(t).where(and(eq(t.id, id),eq(t.workspaceId,workspace))).limit(1);
  cache.set(key, row?.name ?? "");
  return row?.name ?? null;
}

/** A notification that materialising produced, ready to be sent. */
export type PendingNotice = { workspaceId: string; notice: Notice };

/** Send queued notifications. Sequential and best-effort — notifyWorkspace
 *  swallows its own failures, so one bad address can't stop the rest. */
export async function flushNotices(notices: PendingNotice[]): Promise<void> {
  for (const n of notices) await notifyWorkspace(n.workspaceId, n.notice);
}

/** Post any due occurrences of these rules (respecting end date + repeat count),
 *  queue a confirmation alert when one posts, and queue an "upcoming" reminder
 *  ahead of the next due date. Shared by the on-load and cron entry points.
 *
 *  Notifications are RETURNED rather than sent: each one fans out to email and
 *  web-push over the network, and on the dashboard render path that would block
 *  the page behind SMTP and FCM. Callers decide when to flush — the cron awaits
 *  them, the page defers them past the response with `after()`. */
async function materialize(rules: RecurringRow[]): Promise<{ created: number; notices: PendingNotice[] }> {
  const notices: PendingNotice[] = [];
  if (!rules.length) return { created: 0, notices };
  const db = await getDb();
  // "Today" is the tracker's own date, so a bill posts on the right day wherever it is used.
  const zones = new Map((await db.select({ id: appSettings.workspaceId, zone: appSettings.timezone }).from(appSettings)
    .where(inArray(appSettings.workspaceId, [...new Set(rules.map((r) => r.workspaceId))]))).map((z) => [z.id, z.zone]));
  // A reminder is used up only where someone will get it: turning reminders on later still
  // covers a bill that is already close.
  const listening = new Set((await db.selectDistinct({ id: notificationPreferences.workspaceId }).from(notificationPreferences)
    .where(eq(notificationPreferences.topic, "upcoming"))).map((p) => p.id));
  const fallback = todayISO();
  const symCache = new Map<string, string>();
  const nameCache = new Map<string, string>();
  let created = 0;

  for (const r of rules) {
    const zone = zones.get(r.workspaceId);
    const today = zone ? todayIn(zone) : fallback;
    // 1) Catch up on everything due, stopping at the end date or max repetitions.
    let next = r.nextDate;
    const dueDay = dueDayOf(next, r.dueDay);
    let count = r.occurrenceCount;
    const toCreate: (typeof transactions.$inferInsert)[] = [];
    let advanced = false;
    let guard = 0;
    while (next <= today && guard++ < 1000) {
      if (r.endDate && next > r.endDate) break;
      if (r.maxOccurrences != null && count >= r.maxOccurrences) break;
      // Variable bills (autoPost = false) advance the schedule but don't post a guessed amount.
      if (r.autoPost) toCreate.push({ workspaceId: r.workspaceId, type: r.type, amount: r.amount, date: next, note: r.note, accountId: r.accountId, categoryId: r.categoryId });
      count++;
      advanced = true;
      next = advanceRecurringDate(next, r.frequency, dueDay);
    }
    if (advanced) {
      const claimed = await postRecurringOccurrences(db, r, next, count, toCreate);
      if (!claimed) continue;
      created += toCreate.length;
      if (r.alertsEnabled && toCreate.length) {
        const sym = await workspaceSymbol(db, symCache, r.workspaceId);
        const label = r.note || (r.type === "income" ? "Recurring income" : "Recurring payment");
        const accName = await lookupName(db, nameCache, r.workspaceId, r.accountId, "account");
        const catName = await lookupName(db, nameCache, r.workspaceId, r.categoryId, "category");
        const amountStr = `${sym}${Number(r.amount).toFixed(2)}`;
        const lastDate = format(parseISO(toCreate[toCreate.length - 1].date as string), "MMM d, yyyy");
        notices.push({ workspaceId: r.workspaceId, notice: {
          topic: "posted",
          title: `${r.type === "income" ? "Income added" : "Payment added"}: ${amountStr}`,
          body: toCreate.length > 1 ? `${label} — ${toCreate.length} entries were added.` : `${label} was added to your tracker.`,
          heading: r.type === "income" ? "Income added" : "Payment added",
          intro: toCreate.length > 1
            ? `${toCreate.length} recurring entries just posted to your tracker.`
            : `This recurring ${r.type} just posted to your tracker.`,
          detail: {
            amount: `${r.type === "expense" ? "−" : "+"}${amountStr}`,
            tone: r.type,
            rows: [
              { label: "Item", value: label },
              ...(catName ? [{ label: "Category", value: catName }] : []),
              ...(accName ? [{ label: "Account", value: accName }] : []),
              { label: toCreate.length > 1 ? "Latest date" : "Date", value: lastDate },
              ...(r.commitmentType === "emi" && r.maxOccurrences != null ? [{ label: "Instalments", value: count >= r.maxOccurrences ? `All ${r.maxOccurrences} paid` : `${count} of ${r.maxOccurrences} paid` }] : []),
            ],
          },
          ctaLabel: "View transaction",
          url: "/?tab=transactions",
          tag: `posted-${r.id}`,
        } });
      }
    }

    // 2) Remind ahead of the next due date — once per date (deduped via lastRemindedFor).
    const ended = (!!r.endDate && next > r.endDate) || (r.maxOccurrences != null && count >= r.maxOccurrences);
    if (r.alertsEnabled && !ended && r.lastRemindedFor !== next && listening.has(r.workspaceId)) {
      const daysUntil = differenceInCalendarDays(parseISO(next), parseISO(today));
      if (daysUntil >= 0 && daysUntil <= r.remindDaysBefore) {
        const claimed = await db.update(recurring).set({ lastRemindedFor: next })
          .where(and(eq(recurring.id, r.id), sql`${recurring.lastRemindedFor} IS DISTINCT FROM ${next}::date`)).returning({ id: recurring.id });
        if (!claimed.length) continue;
        const sym = await workspaceSymbol(db, symCache, r.workspaceId);
        const when = daysUntil === 0 ? "today" : daysUntil === 1 ? "tomorrow" : `in ${daysUntil} days`;
        const label = r.note || (r.type === "income" ? "Recurring income" : "Recurring payment");
        const accName = await lookupName(db, nameCache, r.workspaceId, r.accountId, "account");
        const catName = await lookupName(db, nameCache, r.workspaceId, r.categoryId, "category");
        const amountStr = `${sym}${Number(r.amount).toFixed(2)}`;
        const prettyNext = format(parseISO(next), "MMM d, yyyy");
        const remindOnly = !r.autoPost;
        notices.push({ workspaceId: r.workspaceId, notice: {
          topic: "upcoming",
          title: remindOnly ? `${r.type === "income" ? "Income due" : "Bill due"}: ${label}` : `Upcoming ${r.type}: ${amountStr}`,
          body: remindOnly ? `${label} is due ${prettyNext} (${when}). ${r.type === "income" ? "Add it when it arrives." : "Log the amount you paid."}` : `${label} is scheduled for ${prettyNext} (${when}).`,
          heading: remindOnly ? (r.type === "income" ? "Income due" : "Bill due — log it") : r.type === "income" ? "Upcoming income" : "Upcoming payment",
          intro: remindOnly
            ? (r.type === "income" ? `This income is due ${when} (${prettyNext}). Add the actual amount once it arrives.` : `This bill is due ${when} (${prettyNext}). Log the actual amount once you've paid it.`)
            : `Heads up — this is scheduled to post ${when} (${prettyNext}).`,
          detail: {
            amount: `${r.type === "expense" ? "−" : "+"}${amountStr}${remindOnly ? " est." : ""}`,
            tone: r.type,
            rows: [
              { label: "Item", value: label },
              ...(catName ? [{ label: "Category", value: catName }] : []),
              ...(accName ? [{ label: "Account", value: accName }] : []),
              { label: "When", value: `${when[0].toUpperCase()}${when.slice(1)} · ${prettyNext}` },
            ],
          },
          ctaLabel: remindOnly ? (r.type === "income" ? "Add income" : "Log payment") : "Review in app",
          url: remindOnly ? "/?tab=transactions" : "/",
          tag: `remind-${r.id}`,
        } });
      }
    }
  }
  return { created, notices };
}

/** Materialise the active workspace's due recurring rules (called on dashboard
 *  load). The DB writes stay on the render path so a charge that posts today is
 *  visible immediately; the returned notices are the caller's to send. */
export async function processRecurring(): Promise<PendingNotice[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const { notices } = await materialize(
    await db.select().from(recurring).where(eq(recurring.workspaceId, wid)),
  );
  return notices;
}

/** Materialise every due recurring rule across all workspaces — for the cron
 *  job, which has no response to block, so it sends the notices itself. */
export async function processAllRecurring(): Promise<number> {
  const db = await getDb();
  const { created, notices } = await materialize(await db.select().from(recurring));
  await flushNotices(notices);
  return created;
}

export async function getRecurring(): Promise<RecurringDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const rows = await db.select({rule:recurring,accountId:accounts.id,categoryId:categories.id}).from(recurring)
    .leftJoin(accounts,and(eq(accounts.id,recurring.accountId),eq(accounts.workspaceId,wid)))
    .leftJoin(categories,and(eq(categories.id,recurring.categoryId),eq(categories.workspaceId,wid)))
    .where(eq(recurring.workspaceId,wid)).orderBy(asc(recurring.nextDate));
  const tagIds = [...new Set(rows.flatMap(r => r.rule.tagIds))];
  const selectedTags = tagIds.length ? await db.select({ id: tags.id, name: tags.name, color: tags.color }).from(tags).where(and(eq(tags.workspaceId, wid), inArray(tags.id, tagIds))) : [];
  const tagsById = new Map(selectedTags.map((t) => [t.id, t]));
  return rows.map(({rule:r,accountId,categoryId}) => ({
    id: r.id, type: r.type, amount: Number(r.amount), note: r.note,
    accountId, categoryId, frequency: r.frequency, nextDate: r.nextDate,
    endDate: r.endDate, maxOccurrences: r.maxOccurrences, occurrenceCount: r.occurrenceCount,
    alertsEnabled: r.alertsEnabled, remindDaysBefore: r.remindDaysBefore,
    commitmentType: r.commitmentType, autoPost: r.autoPost, totalAmount: r.totalAmount != null ? Number(r.totalAmount) : null,
    principal: r.principal != null ? Number(r.principal) : null, interestRate: r.interestRate != null ? Number(r.interestRate) : null,
    dueDay: r.dueDay, priceHistory: r.priceHistory ?? [],
    tags: r.tagIds.flatMap((id) => tagsById.has(id) ? [tagsById.get(id)!] : []),
  }));
}

export type SplitBalanceDTO = { userId: string; name: string; net: number };
export type SplitDTO = { id: string; note: string; creditorId: string; debtorId: string; amount: number };
export type SplitData = { meId: string; otherMembers: { id: string; name: string }[]; balances: SplitBalanceDTO[]; splits: SplitDTO[];
  reimbursementWorkspace?:string; settlements?:SettlementRow[] };

export async function getSplitData(): Promise<SplitData> {
  const wid = await getActiveWorkspaceId();
  const me = await getCurrentUser();
  if (!wid || !me) return { meId: "", otherMembers: [], balances: [], splits: [] };
  const db = await getDb();
  const [rows, members] = await Promise.all([
    db.select().from(splits).where(and(eq(splits.workspaceId, wid), isNull(splits.settledAt))).orderBy(desc(splits.createdAt)),
    getMembers(),
  ]);
  const nameOf = (id: string) => { const m = members.find((x) => x.id === id); return m?.name || m?.email || "Member"; };
  const net = computeBalances(me.id, rows.map((r) => ({ creditorId: r.creditorId, debtorId: r.debtorId, amount: Number(r.amount) })));
  const local = !isPersonalLedger(wid) && await getHouseholdDb();
  return {
    ...(local ? {reimbursementWorkspace:wid,settlements:await listReimbursements(local,{workspace:wid,actor:me.id})} : {}),
    meId: me.id,
    otherMembers: members.filter((m) => m.id !== me.id).map((m) => ({ id: m.id, name: m.name || m.email })),
    balances: [...net.entries()].filter(([, v]) => Math.abs(v) > 0.005).map(([uid, v]) => ({ userId: uid, name: nameOf(uid), net: v })),
    splits: rows.map((r) => ({ id: r.id, note: r.note, creditorId: r.creditorId, debtorId: r.debtorId, amount: Number(r.amount) })),
  };
}

/** Who added how much to each goal. Empty before migration 0035 is applied. */
async function goalPeople(db: Awaited<ReturnType<typeof getDb>>, workspace: string) {
  const map = new Map<string, { name: string; amount: number }[]>();
  try {
    const res = await db.execute(sql`SELECT c.goal_id AS "goalId", coalesce(nullif(u.name,''), u.email, 'Someone') AS name, sum(c.amount)::float8 AS amount
      FROM goal_contributions c LEFT JOIN users u ON u.id = c.user_id
      WHERE c.workspace_id = ${workspace} GROUP BY c.goal_id, coalesce(nullif(u.name,''), u.email, 'Someone')
      HAVING sum(c.amount) <> 0 ORDER BY sum(c.amount) DESC`);
    for (const r of res.rows as { goalId: string; name: string; amount: number }[])
      map.set(r.goalId, [...(map.get(r.goalId) ?? []), { name: r.name, amount: Number(r.amount) }]);
  } catch { /* table not created yet */ }
  return map;
}

export async function getGoals(): Promise<GoalDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  if(merchantRulesEnabled() || hostedHouseholdEnabled()){
    const {rows}=await db.execute(sql`${sql.raw(goalProgressSelect)} WHERE g.workspace_id=${wid} ORDER BY g.created_at`);
    return rows.map(g=>({id:String(g.id),name:String(g.name),targetAmount:Number(g.target_amount),
      savedAmount:Number(g.confirmed),openingProgress:Number(g.opening),reserved:Number(g.reserved),
      outside:Number(g.outside),openingReviewed:g.reviewed===true,deadline:g.deadline?String(g.deadline):null,color:String(g.color)}));
  }
  const rows=await db.select().from(goals).where(eq(goals.workspaceId,wid)).orderBy(asc(goals.createdAt));
  const people=await goalPeople(db,wid);
  return rows.map(g=>({id:g.id,name:g.name,targetAmount:Number(g.targetAmount),savedAmount:Number(g.savedAmount),deadline:g.deadline,color:g.color,byPerson:people.get(g.id)}));
}

async function tagsByTransaction(db: Awaited<ReturnType<typeof getDb>>, workspace: string, txIds: string[]): Promise<Map<string, TagRef[]>> {
  const map = new Map<string, TagRef[]>();
  if (!txIds.length) return map;
  const rows = await db
    .select({ txId: transactionTags.transactionId, id: tags.id, name: tags.name, color: tags.color })
    .from(transactionTags)
    .innerJoin(tags, and(eq(transactionTags.tagId, tags.id),eq(tags.workspaceId,workspace)))
    .where(inArray(transactionTags.transactionId, txIds));
  for (const r of rows) {
    const arr = map.get(r.txId) ?? [];
    arr.push({ id: r.id, name: r.name, color: r.color });
    map.set(r.txId, arr);
  }
  return map;
}

export async function getTransactionsInRange(start: string, end: string, limit?: number): Promise<TransactionDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const query = db.select({
    revision:sql<string>`"transactions".xmin::text`,
    id:transactions.id, type:transactions.type, amount:transactions.amount, date:transactions.date, note:transactions.note,
    accountId:accounts.id, categoryId:categories.id,
    account:{name:accounts.name,icon:accounts.icon,color:accounts.color},
    category:{name:categories.name,icon:categories.icon,color:categories.color},
    creator:{name:users.name,email:users.email},
  }).from(transactions)
    .leftJoin(accounts,and(eq(accounts.id,transactions.accountId),eq(accounts.workspaceId,wid)))
    .leftJoin(categories,and(eq(categories.id,transactions.categoryId),eq(categories.workspaceId,wid)))
    .leftJoin(users,eq(users.id,transactions.createdBy))
    .where(and(eq(transactions.workspaceId,wid),gte(transactions.date,start),lt(transactions.date,end)))
    .orderBy(desc(transactions.date),desc(transactions.createdAt));
  const rows = await (limit === undefined ? query : query.limit(limit));
  const ids=rows.map(t=>t.id);
  const [tagMap,allocationMap]=await Promise.all([tagsByTransaction(db,wid,ids),allocationsFor(db,wid,ids)]);
  return rows.map((t) => ({
    id: t.id, revision:t.revision, type: t.type, amount: Number(t.amount), date: t.date, note: t.note,
    accountId: t.accountId, categoryId: t.categoryId,
    account: t.account ? { name: t.account.name, icon: t.account.icon, color: t.account.color } : null,
    category: t.category ? { name: t.category.name, icon: t.category.icon, color: t.category.color } : null,
    createdByName: t.creator ? (t.creator.name || t.creator.email) : null,
    tags: tagMap.get(t.id) ?? [], allocations:allocationMap.get(t.id),
  }));
}

export async function getTags(): Promise<TagDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const rows = await db
    .select({ id: tags.id, name: tags.name, color: tags.color, count: sql<number>`count(${transactions.id})` })
    .from(tags)
    .leftJoin(transactionTags, eq(transactionTags.tagId, tags.id))
    .leftJoin(transactions, and(eq(transactions.id,transactionTags.transactionId),eq(transactions.workspaceId,wid)))
    .where(eq(tags.workspaceId, wid))
    .groupBy(tags.id)
    .orderBy(asc(tags.name));
  return rows.map((r) => ({ id: r.id, name: r.name, color: r.color, count: Number(r.count) }));
}

export async function getAllTransactions(): Promise<TransactionDTO[]> {
  return getTransactionsInRange("0001-01-01", "9999-12-31");
}

export const getMembers = cache(async (): Promise<MemberDTO[]> => {
  const [wid, actor] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
  if (!wid || !actor) return [];
  const db = await getDb();
  return db
    .select({ id: users.id, email: users.email, name: users.name, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(and(eq(workspaceMembers.workspaceId, wid), inArray(workspaceMembers.role, householdRoles),
      sql`EXISTS (SELECT 1 FROM workspace_members AS reader WHERE reader.workspace_id=${wid}
        AND reader.user_id=${actor.id} AND reader.role IN ('owner','member','viewer'))`))
    .orderBy(asc(workspaceMembers.createdAt));
});

export async function getInvites(): Promise<string[]> {
  const [wid, actor] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
  if (!wid || !actor) return [];
  const db = await getDb();
  // Check current ownership and membership in the same read as the addresses.
  const rows = await db.select({ email: invitations.email }).from(invitations)
    .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(and(eq(workspaces.id, wid), eq(workspaces.ownerId, actor.id),
      eq(workspaceMembers.userId, actor.id), eq(workspaceMembers.role, "owner")))
    .orderBy(asc(invitations.createdAt));
  return rows.map((r) => r.email);
}

export async function getSettings(): Promise<SettingsDTO> {
  const fallback = () => {
    const c = findCurrencyByCode(DEFAULT_CURRENCY_CODE) ?? CURRENCIES[0];
    return { currencyCode: c.code, currency: c.symbol, locale: c.locale, country: countryOfCurrency(c.code), chosenCountry: null, timezone: null };
  };
  const wid = await getActiveWorkspaceId();
  if (!wid) return fallback();
  const db = await getDb();
  let rows = await db.select().from(appSettings).where(eq(appSettings.workspaceId, wid));
  if (!rows.length) {
    // A new tracker starts in the currency of where it is opened; it can be changed in Settings.
    const { visitorRegion } = await import("./visitor-currency");
    const local = await visitorRegion();
    await db.insert(appSettings).values({ workspaceId: wid, ...(local ? { currencyCode: local.currency, country: local.code, timezone: local.timezone } : {}) }).onConflictDoNothing();
    rows = await db.select().from(appSettings).where(eq(appSettings.workspaceId, wid));
  }
  const cur = findCurrencyByCode(rows[0]?.currencyCode ?? DEFAULT_CURRENCY_CODE) ?? CURRENCIES[0];
  // Numbers are written the way the tracker's country writes them; the currency decides only the symbol.
  const region = regionOf(rows[0]?.country);
  return {
    currencyCode: cur.code, currency: cur.symbol, locale: region?.locale ?? cur.locale,
    country: region?.code ?? countryOfCurrency(cur.code), chosenCountry: region?.code ?? null, timezone: validTimezone(rows[0]?.timezone),
  };
}

/** Today's date where this tracker is used. The server's own clock is hours ahead of or behind it. */
export async function trackerToday(): Promise<string> {
  const { timezone, country } = await getSettings();
  return todayIn(timezone ?? regionOf(country)?.timezone);
}

/** What each category spent in a month (yyyy-MM), without a category under "". Split purchases and refunds count where they belong. */
async function monthSpending(db: Awaited<ReturnType<typeof getDb>>, wid: string, month?: string): Promise<Record<string, number>> {
  const { start, end } = getRange("month", month ? `${month}-01` : await trackerToday());
  const postings=categoryPostings(db,undefined,true);
  const rows = await db
    .select({ categoryId: postings.categoryId, total: sql<string>`coalesce(sum(${postings.amount}), 0)` })
    .from(postings)
    .where(and(eq(postings.workspaceId, wid), eq(postings.type, "expense"), gte(postings.date, start), lt(postings.date, end)))
    .groupBy(postings.categoryId);
  return Object.fromEntries(rows.map((r) => [r.categoryId ?? "", Number(r.total)]));
}

/** Spending in a month that no category limit covers. */
export async function getSpendingWithoutLimit(month: string): Promise<number> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return 0;
  const db = await getDb();
  const [spent, limits] = await Promise.all([monthSpending(db, wid, month), db.select({ id: budgets.categoryId }).from(budgets).where(eq(budgets.workspaceId, wid))]);
  const covered = new Set(limits.map((l) => l.id));
  return Object.entries(spent).reduce((sum, [id, amount]) => (covered.has(id) ? sum : sum + amount), 0);
}

/** Category limits and what is spent against them, this month unless another (yyyy-MM) is given. */
export async function getBudgetProgress(month?: string): Promise<BudgetProgressDTO[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const rows = await db
    .select({ categoryId: budgets.categoryId, amount: budgets.amount, name: categories.name, icon: categories.icon, color: categories.color })
    .from(budgets)
    .innerJoin(categories, and(eq(budgets.categoryId, categories.id),eq(categories.workspaceId,wid)))
    .where(eq(budgets.workspaceId, wid));
  if (!rows.length) return [];

  const spent = await monthSpending(db, wid, month);

  return rows
    .map((r) => ({ categoryId: r.categoryId, name: r.name, icon: r.icon, color: r.color, budget: Number(r.amount), spent: spent[r.categoryId] ?? 0 }))
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget);
}

/** Income and spending set against a fair stretch before: see comparePeriod. */
export type Comparison = { income: number; expense: number; prevIncome: number; prevExpense: number; label: string };

export async function getComparison(type: RangeType, anchor: string, today: string): Promise<Comparison | null> {
  const period = comparePeriod(type, anchor, today);
  if (!period) return null;
  const [now, before] = await Promise.all([getRangeTotals(getRange(type, anchor).start, period.currentEnd), getRangeTotals(period.start, period.end)]);
  return { ...now, prevIncome: before.income, prevExpense: before.expense, label: period.label };
}

export async function getRangeTotals(start: string, end: string): Promise<{ income: number; expense: number }> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return { income: 0, expense: 0 };
  const db = await getDb();
  const rows = await db
    .select({ type: transactions.type, total: sql<string>`coalesce(sum(${transactions.amount}), 0)` })
    .from(transactions)
    .where(and(eq(transactions.workspaceId, wid), gte(transactions.date, start), lt(transactions.date, end)))
    .groupBy(transactions.type);
  let income = 0, expense = 0;
  for (const r of rows) { if (r.type === "income") income = Number(r.total); else expense = Number(r.total); }
  return { income, expense };
}

export async function getNetWorthSeries(): Promise<NetWorthPoint[]> {
  const wid = await getActiveWorkspaceId();
  if (!wid) return [];
  const db = await getDb();
  const accs = await db.select({ initial: accounts.initialBalance }).from(accounts).where(eq(accounts.workspaceId, wid));
  const base = accs.reduce((s, a) => s + Number(a.initial), 0);
  const rows = await db
    .select({
      ym: sql<string>`to_char(${transactions.date}, 'YYYY-MM')`,
      delta: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else -${transactions.amount} end), 0)`,
    })
    .from(transactions)
    .where(eq(transactions.workspaceId, wid))
    .groupBy(sql`to_char(${transactions.date}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${transactions.date}, 'YYYY-MM')`);
  if (!rows.length) return [];

  // Walk every calendar month from the first with activity through to the
  // current one. Grouping alone only yields months that *have* transactions, so
  // a quiet month used to vanish — compressing the axis and making the line
  // misreport its own slope.
  const deltas = new Map(rows.map((r) => [r.ym, Number(r.delta)]));
  const lastActive = rows[rows.length - 1].ym;
  const thisMonth = (await trackerToday()).slice(0, 7);
  const stop = parseISO(`${lastActive > thisMonth ? lastActive : thisMonth}-01`);

  const out: NetWorthPoint[] = [];
  let cursor = parseISO(`${rows[0].ym}-01`);
  let running = base;
  for (let guard = 0; cursor <= stop && guard < 1200; guard++) {
    const key = format(cursor, "yyyy-MM");
    running += deltas.get(key) ?? 0;
    out.push({ key, value: running });
    cursor = addMonths(cursor, 1);
  }
  return out;
}
