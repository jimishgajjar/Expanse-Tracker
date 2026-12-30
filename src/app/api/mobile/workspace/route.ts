import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/session";
import { renameWorkspaceFor } from "@/lib/rename-workspace";

export const dynamic = "force-dynamic";

/** Rename any tracker the person owns, not only the open one. */
export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const res = await renameWorkspaceFor(await getDb(), s.user.id, await req.json().catch(() => null));
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
