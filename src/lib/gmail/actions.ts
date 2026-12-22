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
import { GmailError } from "./google";
import { decide, getConnections, listEntries, pendingKind, removeConnection, syncMember, type Connection, type Entry, type Member } from "./inbox";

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

/** Add one reviewed email to the tracker. Each kind reuses the same path as entering it by hand. */
export async function addEmailEntry(input: unknown): Promise<Result<View>> {
  try {
    const m = await member();
    const db = await getDb();
    const d = z.object({
      id: ref, account: ref, amount, date: day, note: z.string().trim().max(200).default(""),
      category: ref.nullable().default(null), from: ref.nullable().default(null),
      due: day.nullable().default(null), minimum: z.number().min(0, "The minimum payment can't be below zero.").max(99_999_999).nullable().default(null),
    }).parse(input);
    const kind = await pendingKind(db, m, d.id);
    if (!kind) return { ok: false, error: "That email was already handled. Refresh the list." };
    const scope = { workspace: m.workspace, actor: m.user };
    if (kind === "purchase" || kind === "refund") {
      // The request id is the email's own id, so a second tap can never add it twice.
      await createWithHistory(db, m.workspace, { id: m.user, name: m.name }, {
        type: kind === "refund" ? "income" : "expense", amount: d.amount, date: d.date, accountId: d.account,
        note: d.note || (kind === "refund" ? "Refund" : "Card purchase"), categoryId: kind === "refund" ? null : d.category, requestId: `gmail-${d.id}`,
      });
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
