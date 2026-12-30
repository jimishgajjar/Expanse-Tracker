import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getRecurring } from "@/lib/queries";
import { createRecurring } from "@/lib/actions";
import { emiPlan } from "@/lib/emi";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rules = await getRecurring();
  return NextResponse.json({ recurring: rules.map((r) => ({ ...r, plan: r.type === "expense" && r.commitmentType === "emi" ? emiPlan(r) : null })) });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const res = await createRecurring(await req.json().catch(() => null));
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Couldn't create." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
