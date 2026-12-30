import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { allocateToGoal } from "@/lib/monthly-planning-actions";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { contributeGoal } from "@/lib/actions";

export const dynamic = "force-dynamic";

// With an account, the money is set aside from it (or taken back). `id` makes a repeated request safe.
const schema = z.object({ amount: z.coerce.number(), account: z.string().min(1).optional(), release: z.boolean().default(false), id: z.uuid().optional() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
  const { amount, account, release, id: request } = p.data;
  if (account) {
    const workspace = await getActiveWorkspaceId();
    if (!workspace || !request) return NextResponse.json({ error: "Reopen the goal and try again." }, { status: 400 });
    const saved = await allocateToGoal(workspace, { id: request, account, goal: id, amount: amount.toFixed(2), release });
    return saved.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: saved.error }, { status: 400 });
  }
  const res = await contributeGoal(id, amount);
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Couldn't contribute." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
