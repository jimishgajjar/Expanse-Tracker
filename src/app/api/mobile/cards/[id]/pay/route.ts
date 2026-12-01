import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { recordCardPayment } from "@/lib/card-actions";

export const dynamic = "force-dynamic";

/** A payment is a transfer from the chosen account. The request id makes a retry harmless. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const res = await recordCardPayment({ ...(body && typeof body === "object" ? body : {}), card: (await params).id });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
