import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp from "sharp";
import type { AppDb } from "../db";

const state = vi.hoisted(() => ({ db: null as unknown as AppDb, on: true, role: "owner", workspace: "w", signedIn: true }));
vi.mock("../db", () => ({ getDb: async () => state.db }));
vi.mock("../merchant-rule-feature", () => ({ merchantRulesEnabled: () => state.on }));
vi.mock("../workspace", () => ({ getActiveRole: async () => state.role }));
vi.mock("../session", () => ({ getSession: async () => (state.signedIn ? { sessionId: "s", workspaceId: state.workspace, user: { id: "u" } } : null) }));
import { DELETE, GET, POST } from "@/app/api/mobile/receipts/[id]/route";

let pg: PGlite, photo: string;
const ctx = (id = "t") => ({ params: Promise.resolve({ id }) });
const url = "http://localhost/api/mobile/receipts/t";
const post = (jpeg: unknown, id = "t") => POST(new Request(url, { method: "POST", body: JSON.stringify({ jpeg }) }), ctx(id));
const get = (query = "") => GET(new Request(url + query), ctx());
beforeAll(async () => {
  pg = new PGlite();
  const local = drizzle(pg);
  await migrate(local, { migrationsFolder: "./drizzle" });
  state.db = local as unknown as AppDb;
  await pg.exec(`INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u'),('other','Other','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner');
    INSERT INTO transactions(id,workspace_id,type,amount,date,note) VALUES ('t','w','expense',5,'2026-12-01','Lunch'),('foreign','other','expense',5,'2026-12-01','Not mine');`);
  photo = (await sharp({ create: { width: 2000, height: 2600, channels: 3, background: "#eee" } }).jpeg().toBuffer()).toString("base64");
}, 60000);
beforeEach(async () => { Object.assign(state, { on: true, role: "owner", workspace: "w", signedIn: true }); await pg.exec("DELETE FROM receipt_images"); });
afterAll(async () => { await pg?.close(); });

it("attaches, shows, refuses a second one, and removes", async () => {
  expect(await (await get()).json()).toEqual({ receipt: null });
  const added = await post(photo);
  expect(added.status).toBe(201);
  const { receipt } = await added.json();
  const shown = await get("?file=" + receipt.id);
  expect(shown.headers.get("cache-control")).toBe("private, no-store");
  expect((await sharp(Buffer.from((await shown.json()).jpeg, "base64")).metadata()).width).toBeLessThanOrEqual(1600);
  expect((await post(photo)).status).toBe(409);
  expect((await get("?file=guess")).status).toBe(404);
  expect((await DELETE(new Request(url + "?file=" + receipt.id, { method: "DELETE" }), ctx())).status).toBe(200);
  expect(await (await get()).json()).toEqual({ receipt: null });
});

it("refuses other trackers' entries, viewers, signed-out requests and files that are not photos", async () => {
  expect((await post(photo, "foreign")).status).toBe(400);
  expect((await post(Buffer.from("<script>").toString("base64"))).status).toBe(400);
  expect((await post(undefined)).status).toBe(400);
  state.role = "viewer"; expect((await post(photo)).status).toBe(403);
  state.signedIn = false; expect((await get()).status).toBe(401);
  state.signedIn = true; state.on = false; expect((await get()).status).toBe(404);
  expect((await pg.query("SELECT 1 FROM receipt_images")).rows).toHaveLength(0);
});
