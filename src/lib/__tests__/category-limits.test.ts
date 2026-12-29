import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const h = vi.hoisted(() => ({ db: null as any, ws: null as string | null }));
vi.mock("@/lib/db", () => ({ getDb: async () => h.db }));
vi.mock("@/lib/workspace", () => ({ getActiveWorkspaceId: async () => h.ws }));

import { categoryLimits } from "@/lib/category-limits";
import { limitAfter } from "@/lib/category-limit";

let client: PGlite;
const ids = { a: "", b: "", food: "", fuel: "", other: "", edited: "" };
beforeAll(async () => {
  client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  h.db = db;
  const [u] = await db.insert(schema.users).values({ email: "a@x.com", passwordHash: "x" }).returning();
  const [a, b] = await db.insert(schema.workspaces).values([{ name: "A", ownerId: u.id }, { name: "B", ownerId: u.id }]).returning();
  const [acc] = await db.insert(schema.accounts).values({ workspaceId: a.id, name: "Cash" }).returning();
  const [food, fuel, other] = await db.insert(schema.categories).values([
    { workspaceId: a.id, name: "Food", kind: "expense" }, { workspaceId: a.id, name: "Fuel", kind: "expense" },
    { workspaceId: b.id, name: "Other", kind: "expense" }]).returning();
  await db.insert(schema.budgets).values([
    { workspaceId: a.id, categoryId: food.id, amount: "100" }, { workspaceId: b.id, categoryId: other.id, amount: "50" }]);
  const tx = (amount: string, date: string, categoryId = food.id) =>
    ({ workspaceId: a.id, type: "expense" as const, amount, date, accountId: acc.id, categoryId });
  const [edited] = await db.insert(schema.transactions).values([
    tx("30", "2026-12-01"), tx("40.10", "2026-12-31"), tx("500", "2026-11-30"), tx("600", "2027-01-01"), tx("9", "2026-12-05", fuel.id)]).returning();
  Object.assign(ids, { a: a.id, b: b.id, food: food.id, fuel: fuel.id, other: other.id, edited: edited.id });
});
beforeEach(() => { h.ws = ids.a; });
afterAll(async () => { await client?.close(); });

describe("category limits", () => {
  it("counts only the month of the entry's date", async () => {
    expect(await categoryLimits({ categoryIds: [ids.food], date: "2026-12-15" })).toEqual([{ categoryId: ids.food, name: "Food", limit: 100, spent: 70.1 }]);
    expect((await categoryLimits({ categoryIds: [ids.food], date: "2026-11-02" }))[0].spent).toBe(500);
    expect((await categoryLimits({ categoryIds: [ids.food], date: "2026-10-02" }))[0].spent).toBe(0);
  });
  it("leaves out the entry being edited", async () => {
    expect((await categoryLimits({ categoryIds: [ids.food], date: "2026-12-15", exclude: ids.edited }))[0].spent).toBe(40.1);
  });
  it("skips categories without a limit and other trackers", async () => {
    expect(await categoryLimits({ categoryIds: [ids.fuel, ids.other], date: "2026-12-15" })).toEqual([]);
    h.ws = null;
    expect(await categoryLimits({ categoryIds: [ids.food], date: "2026-12-15" })).toEqual([]);
  });
  it("ignores bad input", async () => {
    expect(await categoryLimits({ categoryIds: [null], date: "2026-12-15" })).toEqual([]);
    expect(await categoryLimits({ categoryIds: [ids.food], date: "nope" })).toEqual([]);
  });
});

describe("limitAfter", () => {
  it("allows spending exactly the limit and warns one cent past it", () => {
    expect(limitAfter({ limit: 100, spent: 70.1 }, 29.9)).toEqual({ after: 100, left: 0, over: false, near: true });
    expect(limitAfter({ limit: 100, spent: 70.1 }, 29.91)).toMatchObject({ left: -0.01, over: true, near: false });
  });
  it("treats an empty amount as nothing spent", () => {
    expect(limitAfter({ limit: 100, spent: 10 }, NaN)).toMatchObject({ after: 10, left: 90, over: false, near: false });
  });
});
