import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import { renameWorkspaceFor } from "../rename-workspace";
import { openPersonalLedger } from "../personal-ledger";
import type { HouseholdDb } from "../household-db";

describe("renaming a tracker", () => {
  const client = new PGlite();
  const db = drizzle(client) as unknown as AppDb;
  const nameOf = async (id: string) => (await client.query<{ name: string }>("SELECT name FROM workspaces WHERE id=$1", [id])).rows[0].name;
  beforeAll(async () => {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    await client.exec(`INSERT INTO users(id,email,name,password_hash) VALUES ('ann','ann@test','Ann','x'),('bob','bob@test','Bob','x');
      INSERT INTO workspaces(id,name,owner_id) VALUES ('main','Main','ann'),('own','Own','ann'),('bobs','Bobs','bob');
      INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('main','ann','owner'),('main','bob','member'),('own','ann','owner'),('bobs','bob','owner');`);
  }, 60000);
  afterAll(() => client.close());

  it("renames shared, unshared and private trackers for their owner", async () => {
    expect(await renameWorkspaceFor(db, "ann", { workspace: "main", name: "  Our   home " })).toEqual({ ok: true, name: "Our home" });
    expect(await renameWorkspaceFor(db, "ann", { workspace: "own", name: "Just me" })).toEqual({ ok: true, name: "Just me" });
    for (const actor of ["ann", "bob"]) {
      const id = await openPersonalLedger(client as unknown as HouseholdDb, { workspace: "main", actor });
      expect(await renameWorkspaceFor(db, actor, { workspace: id, name: "Secret" })).toEqual({ ok: true, name: "Secret" });
      expect(await renameWorkspaceFor(db, actor === "ann" ? "bob" : "ann", { workspace: id, name: "Hacked" })).toMatchObject({ ok: false });
      expect(await nameOf(id)).toBe("Secret");
    }
    expect(await nameOf("bobs")).toBe("Bobs");
  });
  it("refuses members, strangers, unknown trackers and bad names", async () => {
    for (const [actor, workspace] of [["bob", "main"], ["ann", "bobs"], ["ann", "nope"]])
      expect(await renameWorkspaceFor(db, actor, { workspace, name: "Hacked" })).toEqual({ ok: false, error: "Only the owner can rename this tracker." });
    expect(await renameWorkspaceFor(db, "ann", { workspace: "main", name: "   " })).toEqual({ ok: false, error: "Enter a name." });
    expect(await renameWorkspaceFor(db, "ann", { workspace: "main", name: "x".repeat(81) })).toMatchObject({ ok: false });
    expect(await renameWorkspaceFor(db, "ann", null)).toMatchObject({ ok: false });
    expect(await nameOf("main")).toBe("Our home");
    expect(await nameOf("bobs")).toBe("Bobs");
  });
});
