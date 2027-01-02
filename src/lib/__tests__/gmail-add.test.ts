import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const shared = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../db", () => ({ getDb: async () => shared.db }));
vi.mock("../session", () => ({ getCurrentUser: async () => ({ id: "u", name: "Sam", email: "u@demo.test" }) }));
vi.mock("../workspace", () => ({ getActiveWorkspaceId: async () => "w", getActiveRole: async () => "owner" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
import { addEmailEntry } from "../gmail/actions";

let client: PGlite;
beforeAll(async () => {
  client = new PGlite();
  const local = drizzle(client);
  await migrate(local, { migrationsFolder: "./drizzle" });
  shared.db = local;
}, 60000);
beforeEach(async () => {
  await client.exec(`TRUNCATE users, workspaces CASCADE;
    INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u'),('x','Other','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner');
    INSERT INTO accounts(id,workspace_id,name,type,initial_balance) VALUES ('bank','w','Bank','bank',3000);
    INSERT INTO categories(id,workspace_id,name,kind,icon,color) VALUES ('rent','w','Rent','expense','home','#111111'),('gift','w','Gifts','income','gift','#222222');
    INSERT INTO tags(id,workspace_id,name,color) VALUES ('t1','w','Home','#111111'),('t2','w','Shared','#222222'),('far','x','Elsewhere','#333333');
    INSERT INTO email_entries(id,workspace_id,user_id,mailbox,message_id,received_at,sender,subject,kind,amount,merchant,on_date)
      VALUES ('email-entry-out','w','u','u@gmail.test','m1',now(),'Bank','Sent','purchase',31.5,'Priya Shah','2026-12-10'),('email-entry-in','w','u','u@gmail.test','m2',now(),'Bank','Received','refund',20,'Priya Shah','2026-12-10');`);
});
afterAll(() => client?.close());

const saved = async () => (await client.query(`SELECT t.note, t.type, t.category_id, array_remove(array_agg(g.tag_id ORDER BY g.tag_id), NULL) AS tags
  FROM transactions t LEFT JOIN transaction_tags g ON g.transaction_id=t.id GROUP BY t.id ORDER BY t.note`)).rows;
const entry = { account: "bank", date: "2026-12-10" };

it("saves the title, category and tags chosen while reviewing an email", async () => {
  expect(await addEmailEntry({ ...entry, id: "email-entry-out", amount: 31.5, note: "January rent", category: "rent", tags: ["t2", "t1"] })).toMatchObject({ ok: true });
  expect(await addEmailEntry({ ...entry, id: "email-entry-in", amount: 20, note: "Birthday", category: "gift", tags: ["t1"] })).toMatchObject({ ok: true, entries: [] });
  expect(await saved()).toEqual([
    { note: "Birthday", type: "income", category_id: "gift", tags: ["t1"] },
    { note: "January rent", type: "expense", category_id: "rent", tags: ["t1", "t2"] },
  ]);
});
it("still accepts a phone that sends no tags", async () => {
  expect(await addEmailEntry({ ...entry, id: "email-entry-in", amount: 20, note: "Birthday", category: null })).toMatchObject({ ok: true });
  expect(await saved()).toEqual([{ note: "Birthday", type: "income", category_id: null, tags: [] }]);
});
it("refuses another tracker's tag or the wrong kind of category, and keeps the email waiting", async () => {
  expect(await addEmailEntry({ ...entry, id: "email-entry-out", amount: 31.5, note: "Rent", tags: ["far"] })).toMatchObject({ ok: false });
  expect(await addEmailEntry({ ...entry, id: "email-entry-out", amount: 31.5, note: "Rent", category: "gift" })).toMatchObject({ ok: false });
  expect(await saved()).toEqual([]);
  expect((await client.query("SELECT status FROM email_entries WHERE id='email-entry-out'")).rows).toEqual([{ status: "pending" }]);
});
