import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getAccountsWithBalances, getCategories } from "@/lib/queries";
import { parseQuickEntry } from "@/lib/quick-parse";

export const dynamic = "force-dynamic";

const schema = z.object({ text: z.string().trim().min(1).max(200), today: z.iso.date() });

/** Turn a typed sentence such as "40 groceries yesterday" into form values. Saves nothing. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Type an amount and what it was for." }, { status: 400 });
  const [accounts, categories] = await Promise.all([getAccountsWithBalances(), getCategories()]);
  const entry = parseQuickEntry(p.data.text, {
    today: p.data.today, categories,
    accounts: accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, card: a.type === "card" })),
  });
  return NextResponse.json({ entry }, { headers: { "Cache-Control": "private, no-store" } });
}
