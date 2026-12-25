import sharp from "sharp";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getActiveRole } from "@/lib/workspace";
import { canEditSharedLedger } from "@/lib/household-access";
import { merchantRulesEnabled } from "@/lib/merchant-rule-feature";
import { attachReceipt, maxReceiptBytes, normalizeReceipt, receiptBytes, ReceiptError, receiptInfo, removeReceipt } from "@/lib/receipt-images";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });

/** The receipt photo of one entry, for the phone app. Photos travel as base64 inside JSON, already shrunk by the phone. */
async function handle(req: Request, ctx: Context) {
  if (!merchantRulesEnabled()) return json({ error: "Receipts are unavailable on this server." }, 404);
  const session = await getSession();
  if (!session?.workspaceId) return json({ error: "Unauthorized" }, 401);
  if (req.method !== "GET" && !canEditSharedLedger(await getActiveRole())) return json({ error: "Editing access is required to change receipts." }, 403);
  const { id } = await ctx.params, scope = { workspace: session.workspaceId, actor: session.user.id };
  const file = new URL(req.url).searchParams.get("file");
  try {
    const db = await getDb();
    if (req.method === "GET") {
      const info = await receiptInfo(db, scope, id);
      if (!file) return json({ receipt: info });
      const data = await receiptBytes(db, scope, id, file);
      if (!data) return json({ error: "Receipt unavailable." }, 404);
      // A phone screen needs no more, and it keeps the answer well under the host's size limit.
      const small = await sharp(data).resize({ width: 1600, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      return json({ jpeg: small.toString("base64") });
    }
    if (req.method === "DELETE") {
      await removeReceipt(db, scope, id, file ?? "");
      return json({ receipt: null });
    }
    if (await receiptInfo(db, scope, id)) return json({ error: "Remove the existing receipt before attaching another." }, 409);
    if (Number(req.headers.get("content-length")) > maxReceiptBytes * 1.4) return json({ error: "Choose a photo up to 5 MB." }, 413);
    const body = (await req.json().catch(() => null)) as { jpeg?: unknown } | null;
    if (typeof body?.jpeg !== "string" || !body.jpeg) return json({ error: "Select a photo." }, 400);
    await attachReceipt(db, scope, id, await normalizeReceipt(Buffer.from(body.jpeg, "base64"), "image/jpeg"));
    return json({ receipt: await receiptInfo(db, scope, id) }, 201);
  } catch (e) {
    return json({ error: e instanceof ReceiptError ? e.message : "Receipt request failed." }, e instanceof ReceiptError ? 400 : 500);
  }
}
export { handle as GET, handle as POST, handle as DELETE };
