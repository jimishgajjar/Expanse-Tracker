"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getDb } from "./db";
import { getCurrentUser } from "./session";
import { getActiveRole, getActiveWorkspaceId } from "./workspace";
import { canEditSharedLedger } from "./household-access";
import { fileImportsEnabled } from "./file-import-model";
import { createCard, listCards, payCard, saveStatement, updateCard, type Scope } from "./card-store";
import type { CardRow } from "./cards";
import { NETWORKS } from "./card-look";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const day = z.iso.date("Pick a valid date.");
const amount = z.number("Enter a valid amount.").max(99_999_999).min(-99_999_999)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most two decimals.");
const monthDay = z.number("Days go from 1 to 31.").int("Days go from 1 to 31.").min(1, "Days go from 1 to 31.").max(31, "Days go from 1 to 31.").nullable();
const ref = z.string().min(1).max(128);
const details = z.object({
  name: z.string().trim().min(1, "Give the card a name.").max(60),
  last4: z.string().regex(/^\d{4}$/, "Enter only the last 4 digits.").nullable(),
  limit: amount.refine((n) => n > 0, "The limit must be more than zero.").nullable(),
  statementDay: monthDay,
  dueDay: monthDay,
  bank: z.string().trim().max(40, "Use at most 40 characters for the bank.").nullable(),
  network: z.enum(Object.keys(NETWORKS) as [string, ...string[]], "Choose a card network.").nullable(),
  holder: z.string().trim().max(40, "Use at most 40 characters for the name on the card.").nullable(),
  apr: z.number("Enter the interest rate as a number.").min(0, "The interest rate can't be below zero.").max(100, "Enter the yearly interest rate, such as 19.99.").nullable().optional(),
  cashbackRate: z.number("Enter the cashback rate as a number.").min(0, "The cashback rate can't be below zero.").max(100, "Enter the cashback rate as a percentage, such as 1.5.").nullable().optional(),
  today: day,
});

async function scope(write: boolean): Promise<Scope> {
  const [workspace, user] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
  if (!workspace || !user) throw new Error("You're not signed in.");
  if (write && !canEditSharedLedger(await getActiveRole())) throw new Error("You do not have editing access to this tracker.");
  return { workspace, actor: user.id };
}
function failure(e: unknown): { ok: false; error: string } {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : "";
  if (/(card_details|column).*does not exist/.test(text)) return { ok: false, error: "Cards need a database update that hasn't been applied yet." };
  if (/not signed in|editing access/.test(text)) return { ok: false, error: (e as Error).message };
  return { ok: false, error: "Couldn't confirm that. Try again." };
}
async function change(run: (s: Scope) => Promise<boolean>, refused: string): Promise<Result> {
  try {
    if (!(await run(await scope(true)))) return { ok: false, error: refused };
    revalidatePath("/");
    return { ok: true };
  } catch (e) { return failure(e); }
}

export async function loadCards(today: string): Promise<Result<{ cards: CardRow[]; imports: boolean }>> {
  try {
    const on = day.parse(today);
    return { ok: true, cards: await listCards(await getDb(), await scope(false), on), imports: fileImportsEnabled() };
  } catch (e) { return failure(e); }
}

export async function addCard(input: unknown): Promise<Result> {
  return change(async (s) => {
    const d = details.extend({ id: z.uuid(), owed: amount }).parse(input);
    return createCard(await getDb(), s, d.id, d, d.owed, d.today);
  }, "That card couldn't be added.");
}

export async function editCard(id: string, input: unknown): Promise<Result> {
  return change(async (s) => {
    const d = details.parse(input);
    return updateCard(await getDb(), s, ref.parse(id), d, d.today);
  }, "That card is no longer here.");
}

export async function enterStatement(input: unknown): Promise<Result> {
  return change(async (s) => {
    const d = z.object({ id: ref, date: day, amount, due: day.nullable(), minimum: amount.refine((n) => n >= 0, "The minimum payment can't be below zero.").nullable().optional() }).refine((v) => !v.due || v.due > v.date, "The due date must be after the statement date.").parse(input);
    return saveStatement(await getDb(), s, d.id, d.date, d.amount, d.due, d.minimum ?? null);
  }, "Save the card's statement day first.");
}

export async function recordCardPayment(input: unknown): Promise<Result> {
  return change(async (s) => {
    const d = z.object({
      id: z.uuid(), card: ref, from: ref, date: day,
      amount: amount.refine((n) => n > 0, "Enter an amount greater than zero."),
    }).parse(input);
    return payCard(await getDb(), s, d);
  }, "Choose a card and a bank or cash account in this tracker.");
}
