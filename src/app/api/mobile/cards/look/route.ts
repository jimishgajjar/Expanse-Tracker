import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { cardLook } from "@/lib/card-look";

export const dynamic = "force-dynamic";

/** How a card would be drawn, for the preview while its details are typed. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const text = (key: string) => (q.get(key) ?? "").slice(0, 60);
  return NextResponse.json(cardLook({ name: text("name"), bank: text("bank") || null, network: text("network") || null, holder: null, last4: null }));
}
