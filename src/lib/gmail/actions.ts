"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { getCurrentUser } from "../session";
import { getActiveRole, getActiveWorkspaceId } from "../workspace";
import { canEditSharedLedger } from "../household-access";
import { createWithHistory, TransactionCreateError } from "../transaction-create";
import { sql } from "drizzle-orm";
import { payCard, saveStatement } from "../card-store";
import { lastClose } from "../cards";
import { rateLimit } from "../rate-limit";
import { GmailError, gmailConfigured } from "./google";
import { decide, getConnections, listEntries, pendingKind, removeConnection, syncDue, syncMember, type Connection, type Entry, type Member } from "./inbox";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
type View = { connections: Connection[]; entries: Entry[] };

const day = z.iso.date("Pick a valid date.");
const amount = z.number("Enter a valid amount.").positive("Enter an amount greater than zero.").max(99_999_999)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most two decimals.");
const ref = z.string().min(1).max(128);

async function member(): Promise<Member & { name: string }> {
  const [workspace, user] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
  if (!workspace || !user) throw new Error("You're not signed in.");
  if (!canEditSharedLedger(await getActiveRole())) throw new Error("You do not have editing access to this tracker.");
  return { workspace, user: user.id, name: user.name || user.email || "Workspace member" };
}
function failure(e: unknown): { ok: false; error: string } {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
  if (e instanceof GmailError || e instanceof TransactionCreateError) return { ok: false, error: e.message };
  if (e instanceof Error && /not signed in|editing access/.test(e.message)) return { ok: false, error: e.message };
  return { ok: false, error: "Couldn't confirm that. Try again." };
}
async function view(m: Member): Promise<View> {
  const db = await getDb();
  return { connections: await getConnections(db, m), entries: await listEntries(db, m) };
}

export async function checkGmail(): Promise<Result<View & { found: number }>> {
  try {
    const m = await member();
    const found = await syncMember(await getDb(), m);
    revalidatePath("/");
    return { ok: true, found, ...(await view(m)) };
  } catch (e) { return failure(e); }
}

/** The quiet check when someone opens the tracker, on the website or the phone. At most once every half hour for each member. */
export async function checkGmailOnOpen(): Promise<Result<View & { found: number }>> {
  try {
    const m = await member();
    const db = await getDb();
    const allowed = gmailConfigured() && (await rateLimit(`gmail-open:${m.workspace}:${m.user}`, 1, 30 * 60_000)).ok;
    const found = allowed ? await syncDue(db, m) : 0;
    return { ok: true, found, ...(await view(m)) };
  } catch (e) { return failure(e); }
}

export async function disconnectGmail(email: string): Promise<Result<View>> {
  try {
    const m = await member();
    await removeConnection(await getDb(), m, z.string().min(3).max(320).parse(email));
    revalidatePath("/");
    return { ok: true, ...(await view(m)) };
  } catch (e) { return failure(e); }
}

export async function ignoreEmailEntry(id: string): Promise<Result<View>> {
  try {
    const m = await member();
    await decide(await getDb(), m, ref.parse(id), "ignored");
    revalidatePath("/");
    return { ok: true, ...(await view(m)) };
  } catch (e) { return failure(e); }
}

type Money = { id: string; kind: "purchase" | "refund"; account: string; amount: number; date: string; note: string; category: string | null; tags?: string[] };
/** The request id is the email's own id, so a second tap can never add it twice. */
const addMoney = (db: Awaited<ReturnType<typeof getDb>>, m: Member & { name: string }, d: Money) =>
  createWithHistory(db, m.workspace, { id: m.user, name: m.name }, {
    type: d.kind === "refund" ? "income" : "expense", amount: d.amount, date: d.date, accountId: d.account,
    note: d.note || (d.kind === "refund" ? "Refund" : "Card purchase"), categoryId: d.category, tagIds: d.tags ?? [], requestId: `gmail-${d.id}`,
  });

/**
 * Add the emails the member ticked, exactly as the list showed them. Only ones with nothing missing
 * or doubtful are taken; the rest stay waiting, and one that fails never stops the others.
 */
export async function addEmailEntries(input: unknown): Promise<Result<View & { added: number; left: number }>> {
  try {
    const m = await member();
    const db = await getDb();
    const ticked = z.array(z.object({ id: ref, category: ref.nullable().default(null) })).min(1, "Tick at least one email.").max(50, "Add up to 50 emails at a time.").parse(input);
    const waiting = new Map((await listEntries(db, m)).map((e) => [e.id, e]));
    let added = 0;
    for (const { id, category } of new Map(ticked.map((t) => [t.id, t])).values()) {
      const e = waiting.get(id);
      if (!e?.ready || e.amount === null || !e.accountId || (e.kind !== "purchase" && e.kind !== "refund")) continue;
      try {
        await addMoney(db, m, { id, kind: e.kind, account: e.accountId, amount: e.amount, date: e.date, note: e.merchant.slice(0, 200), category });
        await decide(db, m, id, "added");
        added++;
      } catch (x) {
        if (!(x instanceof TransactionCreateError)) console.error("Adding a card email failed", x instanceof Error ? x.message : x);
      }
    }
    if (!added) return { ok: false, error: "None of these could be added. Review them one by one." };
    revalidatePath("/");
    return { ok: true, added, left: ticked.length - added, ...(await view(m)) };
  } catch (e) { return failure(e); }
}

/** Add one reviewed email to the tracker. Each kind reuses the same path as entering it by hand. */
export async function addEmailEntry(input: unknown): Promise<Result<View>> {
  try {
    const m = await member();
    const db = await getDb();
    const d = z.object({
      id: ref, account: ref, amount, date: day, note: z.string().trim().max(200).default(""),
      category: ref.nullable().default(null), tags: z.array(ref).max(100).default([]), from: ref.nullable().default(null),
      due: day.nullable().default(null), minimum: z.number().min(0, "The minimum payment can't be below zero.").max(99_999_999).nullable().default(null),
    }).parse(input);
    const kind = await pendingKind(db, m, d.id);
    if (!kind) return { ok: false, error: "That email was already handled. Refresh the list." };
    const scope = { workspace: m.workspace, actor: m.user };
    if (kind === "purchase" || kind === "refund") {
      await addMoney(db, m, { ...d, kind });
    } else if (kind === "payment") {
      if (!d.from) return { ok: false, error: "Choose the account the payment came from." };
      if (!(await payCard(db, scope, { id: d.id, card: d.account, from: d.from, amount: d.amount, date: d.date })))
        return { ok: false, error: "Choose a card and a bank or cash account in this tracker." };
    } else {
      if (d.due && d.due <= d.date) return { ok: false, error: "The due date must be after the statement date." };
      // The bill belongs to the card's own statement day, the same date "Enter bill" would use.
      const card = (await db.execute(sql`SELECT statement_day FROM card_details WHERE account_id=${d.account} AND workspace_id=${m.workspace}`)).rows[0] as { statement_day: number | null } | undefined;
      const close = card?.statement_day ? lastClose(d.date, card.statement_day) : null;
      if (!close || !(await saveStatement(db, scope, d.account, close, d.amount, d.due && d.due > close ? d.due : null, d.minimum)))
        return { ok: false, error: "Choose a card, and save its statement day on the Credit cards page first." };
    }
    await decide(db, m, d.id, "added");
    revalidatePath("/");
    return { ok: true, ...(await view(m)) };
  } catch (e) { return failure(e); }
}
