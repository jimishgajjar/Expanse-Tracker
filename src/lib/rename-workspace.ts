import { sql } from "drizzle-orm";
import { z } from "zod";
import type { AppDb } from "./db";

const input = z.object({
  workspace: z.string().min(1).max(128),
  name: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().min(1, "Enter a name.").max(80, "Use 80 characters or fewer.")),
});

export type RenameResult = { ok: true; name: string } | { ok: false; error: string };

/** Changes the name of a tracker, open or not. Only the person who owns it can, because everyone in it sees the name. */
export async function renameWorkspaceFor(db: AppDb, actor: string, raw: unknown): Promise<RenameResult> {
  const p = input.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Enter a name." };
  const { rows } = await db.execute<{ name: string }>(sql`
    UPDATE workspaces w SET name=${p.data.name}
    WHERE w.id=${p.data.workspace} AND w.owner_id=${actor}
      AND EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=w.id AND m.user_id=${actor})
    RETURNING w.name`);
  return rows[0] ? { ok: true, name: rows[0].name } : { ok: false, error: "Only the owner can rename this tracker." };
}
