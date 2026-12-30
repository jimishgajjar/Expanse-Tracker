import {categoryPostings} from "./category-postings";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { format, parseISO, subMonths } from "date-fns";
import { getDb } from "./db";
import { appSettings, budgetAlerts, budgets, categories, notificationPreferences, transactions, workspaces } from "./db/schema";
import { CURRENCIES, DEFAULT_CURRENCY_CODE, findCurrencyByCode } from "./currencies";
import { renderEmail } from "./email-template";
import { notifyWorkspace } from "./notify";
import { isPersonalLedger } from "./household-access";
import { claimCardReminders } from "./card-store";
import { localPersonalDb } from "./local-personal-db";
import { claimPaydayNotices, goalDigestRows, whereToCut } from "./goal-notices";
import { getPlanningDb } from "./household-db";
import { merchantRulesEnabled } from "./merchant-rule-feature";
import { regionOf, todayIn } from "./regions";

const pad = (n: number) => String(n).padStart(2, "0");
function monthRange(d: Date) {
  const start = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
  const nx = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return { start, end: `${nx.getFullYear()}-${pad(nx.getMonth() + 1)}-01` };
}
type DB = Awaited<ReturnType<typeof getDb>>;
async function symbolFor(db: DB, wsId: string, cache: Map<string, string>): Promise<string> {
  const hit = cache.get(wsId);
  if (hit) return hit;
  const [s] = await db.select({ code: appSettings.currencyCode }).from(appSettings).where(eq(appSettings.workspaceId, wsId)).limit(1);
  const sym = (findCurrencyByCode(s?.code ?? DEFAULT_CURRENCY_CODE) ?? CURRENCIES[0]).symbol;
  cache.set(wsId, sym);
  return sym;
}

/** Prepare one monthly summary for households with an opt-in. Delivery checks each channel again. */
export async function sendMonthlyDigests(now = new Date()): Promise<number> {
  await localPersonalDb();
  const db = await getDb();
  const prev = subMonths(now, 1);
  const period = format(prev, "yyyy-MM");
  const monthName = format(prev, "MMMM yyyy");
  const { start, end } = monthRange(prev);
  const base = process.env.APP_URL || "";
  const symCache = new Map<string, string>();
  let sent = 0;

  const households = await db.selectDistinct({id:workspaces.id,name:workspaces.name,ownerId:workspaces.ownerId}).from(workspaces)
    .innerJoin(notificationPreferences,and(eq(notificationPreferences.workspaceId,workspaces.id),eq(notificationPreferences.topic,"monthly")));
  for (const ws of households) {
    if (isPersonalLedger(ws.id)) continue;
    const [setting] = await db.select().from(appSettings).where(eq(appSettings.workspaceId, ws.id)).limit(1);
    if (setting?.lastDigestMonth === period || setting?.digestEnabled === false) continue;
    // Record immediately so an empty/failed month isn't retried forever.
    const claimed = await db.insert(appSettings).values({ workspaceId: ws.id, lastDigestMonth: period })
      .onConflictDoUpdate({ target: appSettings.workspaceId, set: { lastDigestMonth: period },
        setWhere: and(eq(appSettings.digestEnabled,true),sql`${appSettings.lastDigestMonth} IS DISTINCT FROM ${period}`) })
      .returning({id:appSettings.workspaceId});
    if (!claimed.length) continue;

    const txns = await db.select().from(transactions)
      .where(and(eq(transactions.workspaceId, ws.id), gte(transactions.date, start), lt(transactions.date, end)));
    if (!txns.length) continue;

    const sym = await symbolFor(db, ws.id, symCache);
    const fmt = (n: number) => `${sym}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const income = txns.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
    const expense = txns.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);
    const net = income - expense;

    const catSpend = new Map<string, number>();
    for (const t of txns) if (t.type === "expense" && t.categoryId) catSpend.set(t.categoryId, (catSpend.get(t.categoryId) ?? 0) + Number(t.amount));
    const names = catSpend.size
      ? new Map((await db.select({ id: categories.id, name: categories.name }).from(categories).where(and(eq(categories.workspaceId,ws.id),inArray(categories.id, [...catSpend.keys()])))).map((c) => [c.id, c.name]))
      : new Map<string, string>();
    const ranked = [...catSpend.entries()].sort((a, b) => b[1] - a[1]);
    // The month before, for a like-for-like comparison of spending.
    const before = monthRange(subMonths(prev, 1));
    const earlier = await db.select({ amount: transactions.amount, categoryId: transactions.categoryId }).from(transactions)
      .where(and(eq(transactions.workspaceId, ws.id), eq(transactions.type, "expense"), gte(transactions.date, before.start), lt(transactions.date, before.end)));
    const prevSpend = earlier.reduce((sum, t) => sum + Number(t.amount), 0);
    const prevCat = new Map<string, number>();
    for (const t of earlier) if (t.categoryId) prevCat.set(t.categoryId, (prevCat.get(t.categoryId) ?? 0) + Number(t.amount));
    const change = prevSpend > 0 ? Math.round(((expense - prevSpend) / prevSpend) * 100) : null;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;
    const limits = await db.select({ categoryId: budgets.categoryId, amount: budgets.amount }).from(budgets).where(eq(budgets.workspaceId, ws.id));
    const over = limits.filter((b) => (catSpend.get(b.categoryId) ?? 0) > Number(b.amount));
    const biggest = txns.filter((t) => t.type === "expense").sort((a, b) => Number(b.amount) - Number(a.amount))[0];

    let goalRows: Awaited<ReturnType<typeof goalDigestRows>> = [];
    try {
      const planning = merchantRulesEnabled() ? await getPlanningDb() : null;
      if (planning) goalRows = await goalDigestRows(planning, { workspace: ws.id, owner: ws.ownerId, start, end, money: fmt,
        today: todayIn(setting?.timezone ?? regionOf(setting?.country)?.timezone, now),
        cut: whereToCut(catSpend, prevCat, new Map(limits.map((b) => [b.categoryId, Number(b.amount)])), (id) => names.get(id) ?? "A category", fmt) });
    } catch (error) {
      // The rest of the summary is still worth sending.
      console.error("[digest] Goal progress left out.", error instanceof Error ? error.name : "");
    }

    const url = "/?tab=analytics&range=month&date=" + start;
    const html = renderEmail({
      heading: `Your ${monthName} in money`,
      intro: `Here's how "${ws.name}" did last month.`,
      detail: {
        amount: `${net < 0 ? "−" : "+"}${fmt(Math.abs(net))}`,
        tone: net < 0 ? "expense" : "income",
        rows: [
          { label: "Income", value: fmt(income) },
          { label: "Expenses", value: fmt(expense) },
          { label: "Net saved", value: fmt(net) },
          ...(savingsRate !== null ? [{ label: "Savings rate", value: `${savingsRate}% of income kept` }] : []),
          ...(change !== null ? [{ label: "Spending vs month before", value: `${change > 0 ? "+" : ""}${change}%` }] : []),
          ...ranked.slice(0, 3).map(([id, amount], i) => ({ label: i === 0 ? "Top categories" : "", value: `${names.get(id) ?? "Uncategorized"} · ${fmt(amount)}` })),
          ...(over.length ? [{ label: "Over budget", value: over.map((b) => `${names.get(b.categoryId) ?? "A category"} (${fmt(catSpend.get(b.categoryId) ?? 0)} of ${fmt(Number(b.amount))})`).join(", ") }] : []),
          ...(biggest ? [{ label: "Biggest expense", value: `${biggest.note || "—"} · ${fmt(Number(biggest.amount))}` }] : []),
          ...goalRows,
        ],
      },
      cta: base ? { label: "Review this month", url: base + url } : undefined,
      footnote: "You selected the monthly digest in your household notification settings.",
    });
    const destinations = await notifyWorkspace(ws.id,{topic:"monthly",title:`Your ${monthName} in money`,body:"Your monthly summary is ready.",
      emailHtml:html,url,tag:"digest-" + ws.id + "-" + period});
    if (destinations) sent++;
  }
  return sent;
}

/** Notify when a category budget crosses 80% / 100% — once per threshold per month. */
export async function checkBudgetAlerts(now = new Date()): Promise<number> {
  const db = await getDb();
  const period = format(now, "yyyy-MM");
  const { start, end } = monthRange(now);
  const symCache = new Map<string, string>();
  let fired = 0;

  const rows = await db.select({ workspaceId: budgets.workspaceId, categoryId: budgets.categoryId, amount: budgets.amount, name: categories.name })
    .from(budgets).innerJoin(categories, and(eq(budgets.categoryId, categories.id),eq(budgets.workspaceId,categories.workspaceId)));
  for (const b of rows) {
    if (isPersonalLedger(b.workspaceId)) continue;
    const budget = Number(b.amount);
    if (budget <= 0) continue;
    const postings=categoryPostings(db,undefined,true);
    const [agg] = await db.select({ spent: sql<number>`coalesce(sum(${postings.amount}), 0)` }).from(postings)
      .where(and(eq(postings.workspaceId, b.workspaceId), eq(postings.categoryId, b.categoryId), eq(postings.type, "expense"), gte(postings.date, start), lt(postings.date, end)));
    const spent = Number(agg?.spent ?? 0);
    const pct = (spent / budget) * 100;
    const crossed = pct >= 100 ? 100 : pct >= 80 ? 80 : 0;
    if (!crossed) continue;

    const seen = await db.select({ threshold: budgetAlerts.threshold }).from(budgetAlerts)
      .where(and(eq(budgetAlerts.workspaceId, b.workspaceId), eq(budgetAlerts.categoryId, b.categoryId), eq(budgetAlerts.period, period)));
    if (crossed <= seen.reduce((m, a) => Math.max(m, a.threshold), 0)) continue;

    const claimed = await db.insert(budgetAlerts).values({ workspaceId: b.workspaceId, categoryId: b.categoryId, period, threshold: crossed }).onConflictDoNothing().returning({ period: budgetAlerts.period });
    if (!claimed.length) continue;
    const sym = await symbolFor(db, b.workspaceId, symCache);
    await notifyWorkspace(b.workspaceId, {
      topic: "budget",
      title: `Budget ${crossed >= 100 ? "exceeded" : "warning"}: ${b.name} ${Math.round(pct)}%`,
      body: `You've used ${sym}${spent.toFixed(2)} of your ${sym}${budget.toFixed(2)} ${b.name} budget.`,
      heading: crossed >= 100 ? `Over budget: ${b.name}` : `Budget warning: ${b.name}`,
      intro: `You've used ${Math.round(pct)}% of your ${b.name} budget this month.`,
      detail: { amount: `${sym}${spent.toFixed(2)}`, tone: "expense", rows: [{ label: "Budget", value: `${sym}${budget.toFixed(2)}` }, { label: "Used", value: `${Math.round(pct)}%` }] },
      ctaLabel: "Review spending",
      url: "/?tab=analytics",
      tag: `budget-${b.categoryId}-${period}-${crossed}`,
    });
    fired++;
  }
  return fired;
}

/** Tell people their pay arrived while nothing is set aside from it yet. Once per pay. */
export async function sendPaydayNotices(now = new Date()): Promise<number> {
  const planning = merchantRulesEnabled() ? await getPlanningDb() : null;
  if (!planning) return 0;
  const db = await getDb();
  const symCache = new Map<string, string>();
  const { notices, failed } = await claimPaydayNotices(planning, now);
  for (const n of notices) {
    const sym = await symbolFor(db, n.workspace, symCache);
    const fmt = (v: number) => `${sym}${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const goal = n.steps[0].goalName, total = fmt(n.steps.reduce((sum, s) => sum + s.suggested, 0));
    await notifyWorkspace(n.workspace, {
      topic: "payday",
      title: `Pay arrived: set some aside for ${goal}?`,
      body: `Setting aside ${total} now helps ${goal} stay on time.`,
      heading: "Your pay arrived",
      intro: `Setting aside ${total} now helps "${goal}" stay on time. You can change the amount. It only labels the money in your tracker; nothing moves in your bank.`,
      detail: { amount: total, tone: "income", rows: n.steps.flatMap((s) => [
        { label: `${s.accountName}, received ${format(parseISO(s.date), "MMM d")}`, value: fmt(s.received) },
        { label: "Suggested to set aside", value: fmt(s.suggested) },
      ]) },
      ctaLabel: "Set it aside",
      url: "/?tab=goals",
      tag: `payday-${n.steps.map((s) => s.pay).join("-")}`,
    });
  }
  if (failed) throw new Error(`Payday notices: ${failed} not checked`);
  return notices.length;
}

/** Card reminders: enter a new bill, then pay it (3 days before it is due, on the day, and once if late). */
export async function sendCardReminders(now = new Date()): Promise<number> {
  const db = await getDb();
  const symCache = new Map<string, string>();
  let sent = 0;
  for (const r of await claimCardReminders(db, now, true)) {
    if (isPersonalLedger(r.workspace)) continue;
    if (r.kind === "bill") {
      const closed = format(parseISO(r.close), "MMM d");
      await notifyWorkspace(r.workspace, {
        topic: "upcoming",
        title: `New card bill: ${r.name}`,
        body: `Your ${r.name} bill of ${closed} should be ready. Enter its total and due date.`,
        heading: "Your card bill is ready",
        intro: `Your ${r.name} statement closed on ${closed}. Enter the total and the due date from the bill, and you'll be reminded before it is due.`,
        ctaLabel: "Enter bill",
        url: `/?tab=cards&card=${r.id}&bill=1`,
        tag: `card-bill-${r.id}-${r.close}`,
      });
      sent++;
      continue;
    }
    const sym = await symbolFor(db, r.workspace, symCache);
    const amount = `${sym}${r.remaining.toFixed(2)}`;
    const date = format(parseISO(r.due), "MMM d, yyyy");
    const when = r.days < 0 ? "was due" : r.days === 0 ? "is due today" : r.days === 1 ? "is due tomorrow" : `is due in ${r.days} days`;
    await notifyWorkspace(r.workspace, {
      topic: "upcoming",
      title: r.days < 0 ? `Card payment late: ${r.name}` : `Card payment due: ${r.name}`,
      body: `${amount} on ${r.name} ${when} (${date}).`,
      heading: r.days < 0 ? "Card payment is late" : "Card payment due",
      intro: `${amount} from your last ${r.name} statement ${when} (${date}). Pay it in your bank's app, then record the payment here.`,
      detail: { amount, tone: "expense", rows: [{ label: "Card", value: r.name }, { label: "Due", value: date }] },
      ctaLabel: "Record payment",
      url: `/?tab=cards&card=${r.id}&pay=1`,
      tag: `card-${r.id}-${r.due}`,
    });
    sent++;
  }
  return sent;
}
