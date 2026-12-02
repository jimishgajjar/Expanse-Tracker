import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { addCard, loadCards } from "@/lib/card-actions";
import { cardStatus } from "@/lib/cards";
import { bankNames, cardLook } from "@/lib/card-look";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Every card with what the app works out from it, so the phone app has no rules of its own. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const today = new URL(req.url).searchParams.get("today") ?? "";
  const res = await loadCards(today);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  const { country } = await getSettings();
  return NextResponse.json({
    cards: res.cards.map((c) => ({ ...c, status: cardStatus(c, today), look: cardLook(c, country) })),
    banks: bankNames(country),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const res = await addCard(await req.json().catch(() => null));
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
