import { getDb } from "@/lib/db";
import { getSession, pinOwed } from "@/lib/session";
import { keepOpen, newTabNeedsPin } from "@/lib/pin";

const answer = (body: object) => Response.json(body, { headers: { "Cache-Control": "private, no-store" } });

// Every open page asks this regularly. `tab=new` is a tab that hasn't been opened before;
// `active=1` means the person touched the page since it last asked.
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return answer({ viewKey: null, locked: !!(await pinOwed()) });
  const query = new URL(req.url).searchParams;
  const db = await getDb();
  if (query.get("tab") === "new" && (await newTabNeedsPin(db, session.user.id, session.sessionId))) return answer({ viewKey: null, locked: true });
  if (query.get("active") === "1") await keepOpen(db, session.sessionId);
  return answer({ viewKey: session.viewKey });
}
