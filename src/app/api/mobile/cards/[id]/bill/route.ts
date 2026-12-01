import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { enterStatement } from "@/lib/card-actions";

export const dynamic = "force-dynamic";

/** The total and due date typed in from a bill. Changes no entry or balance. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const res = await enterStatement({ ...(body && typeof body === "object" ? body : {}), id: (await params).id });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
