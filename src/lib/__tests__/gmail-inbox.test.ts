import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDb } from "../db";
import { createCard, payCard } from "../card-store";
import { consentUrl, gmailConfigured, htmlToText } from "../gmail/google";
import { countWaiting, decide, getConnections, listEntries, removeConnection, saveConnection, syncEveryone, syncMember } from "../gmail/inbox";

// Google is replaced by a stub; everything else (sealing, reading, storing) is the real code.
let client: PGlite, db: AppDb;
const me = { workspace: "w", user: "u" }, other = { workspace: "w", user: "v" };
const b64 = (s: string) => Buffer.from(s).toString("base64url");
type Stub = { id: string; subject: string; text?: string; html?: string; from?: string };
let mailbox: Stub[] = [], second: Stub[] = [], calls: string[] = [], tokenError = "", secondError = "";

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = "test-client"; process.env.GOOGLE_CLIENT_SECRET = "test-secret"; process.env.GMAIL_TOKEN_KEY = "k".repeat(40);
  client = new PGlite();
  const local = drizzle(client);
  await migrate(local, { migrationsFolder: "./drizzle" });
  db = local as unknown as AppDb;
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input); calls.push(url);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.includes("oauth2.googleapis.com/token")) {
      const two = String(init?.body).includes("refresh_token=second-secret");
      if (two) return secondError ? json({ error: secondError }, 400) : json({ access_token: "access-2" });
      if (tokenError) return json({ error: tokenError }, 400);
      expect(String(init?.body)).toContain("refresh_token=refresh-secret");
      return json({ access_token: "access" });
    }
    if (url.includes("/revoke")) return json({});
    const box = new Headers(init?.headers).get("authorization") === "Bearer access-2" ? second : mailbox;
    if (url.includes("/messages?")) return json({ messages: box.map((m) => ({ id: m.id })) });
    const m = box.find((x) => url.includes(`/messages/${x.id}?`))!;
    return json({ id: m.id, internalDate: String(Date.UTC(2026, 11, 10, 15)), payload: {
      headers: [{ name: "From", value: m.from ?? "Maple Bank <alerts@maplebank.example>" }, { name: "Subject", value: m.subject }],
      parts: [m.html ? { mimeType: "text/html", body: { data: b64(m.html) } } : { mimeType: "text/plain", body: { data: b64(m.text ?? "") } }],
    } });
  });
}, 60000);
beforeEach(async () => {
  mailbox = []; second = []; calls = []; tokenError = ""; secondError = "";
  await client.exec(`TRUNCATE users, workspaces CASCADE;
    INSERT INTO users(id,email,password_hash) VALUES ('u','u@demo.test','x'),('v','v@demo.test','x');
    INSERT INTO workspaces(id,name,owner_id) VALUES ('w','Home','u');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ('w','u','owner'),('w','v','member');
    INSERT INTO accounts(id,workspace_id,name,type,initial_balance) VALUES ('bank','w','Bank','bank',3000);`);
  await createCard(db, { workspace: "w", actor: "u" }, "c1", { name: "Maple Mastercard", last4: "4321", limit: 5000, statementDay: 9, dueDay: 28, bank: "Maple Bank", network: null, holder: null }, 0, "2026-12-01");
  await saveConnection(db, me, "u@gmail.test", "refresh-secret");
});
afterAll(async () => { vi.unstubAllGlobals(); await client?.close(); });

describe("card emails", () => {
  it("asks Google for read-only access", () => {
    expect(gmailConfigured()).toBe(true);
    const url = new URL(consentUrl("https://app.test/api/gmail/callback", "abc"));
    expect(url.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/gmail.readonly");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("state")).toBe("abc");
    // Lets the member pick a second Google account.
    expect(url.searchParams.get("prompt")).toContain("select_account");
  });

  it("never stores the Google token in the clear", async () => {
    const { token } = (await client.query<{ token: string }>("SELECT token FROM gmail_connections")).rows[0];
    expect(token).not.toContain("refresh-secret");
    expect(token.startsWith("v1.")).toBe(true);
  });

  it("turns card emails into suggestions, once, and adds nothing to the ledger", async () => {
    mailbox = [
      { id: "m1", subject: "Transaction alert", text: "A purchase of $54.20 was made at FRESH MART on December 9, 2026 with your card ending in 4321." },
      { id: "m2", subject: "Weekly flyer", text: "Save on your next purchase.", from: "shop@store.example" },
      { id: "m3", subject: "Thank you for your payment", html: "<p>We received your payment of <b>&#36;300.00</b> for your Mastercard ending in 4321.</p>" },
    ];
    expect(await syncMember(db, me)).toBe(2);
    const first = await listEntries(db, me);
    expect(first.map((e) => [e.kind, e.amount, e.accountId, e.date])).toEqual([["payment", 300, "c1", "2026-12-10"], ["purchase", 54.2, "c1", "2026-12-09"]]);
    expect(first[1].merchant).toBe("FRESH MART");
    expect((await client.query("SELECT 1 FROM transactions")).rows).toHaveLength(0);
    // A second check reads nothing twice and opens no email it has already kept.
    calls = [];
    expect(await syncMember(db, me)).toBe(0);
    expect(calls.filter((c) => c.includes("/messages/m1?") || c.includes("/messages/m3?"))).toHaveLength(0);
    expect(await listEntries(db, me)).toHaveLength(2);
    expect((await getConnections(db, me))[0].syncedAt).not.toBeNull();
  });

  it("flags an email that is already recorded, and keeps each member's list private", async () => {
    mailbox = [{ id: "m3", subject: "Thank you for your payment", text: "We received your payment of $300.00 for your Mastercard ending in 4321." }];
    await syncMember(db, me);
    expect((await listEntries(db, me))[0].recorded).toBe(false);
    await payCard(db, { workspace: "w", actor: "u" }, { id: "t1", card: "c1", from: "bank", amount: 300, date: "2026-12-09" });
    expect((await listEntries(db, me))[0].recorded).toBe(true);
    expect(await listEntries(db, other)).toEqual([]);
    expect([await countWaiting(db, me), await countWaiting(db, other)]).toEqual([1, 0]);
    expect(await decide(db, other, (await listEntries(db, me))[0].id, "ignored")).toBe(false);
  });

  it("decides an entry once", async () => {
    mailbox = [{ id: "m1", subject: "Transaction alert", text: "A purchase of $5.00 was made with your card ending in 4321." }];
    await syncMember(db, me);
    const [e] = await listEntries(db, me);
    expect(await decide(db, me, e.id, "ignored")).toBe(true);
    expect(await decide(db, me, e.id, "added")).toBe(false);
    expect(await listEntries(db, me)).toEqual([]);
    expect(await countWaiting(db, me)).toBe(0);
    // Ignored mail does not come back on the next check.
    expect(await syncMember(db, me)).toBe(0);
  });

  it("records why a check failed, and lets the daily job carry on", async () => {
    tokenError = "invalid_grant";
    await expect(syncMember(db, me)).rejects.toThrow(/Connect Gmail again/);
    expect((await getConnections(db, me))[0].lastError).toMatch(/Connect Gmail again/);
    expect(await syncEveryone(db)).toBe(0);
  });

  it("forgets the mailbox and what is waiting on disconnect, but not what was decided", async () => {
    mailbox = [
      { id: "m1", subject: "Transaction alert", text: "A purchase of $5.00 was made with your card ending in 4321." },
      { id: "m4", subject: "Transaction alert", text: "A purchase of $7.00 was made with your card ending in 4321." },
    ];
    await syncMember(db, me);
    await decide(db, me, (await listEntries(db, me))[0].id, "added");
    await removeConnection(db, me, "u@gmail.test");
    expect(await getConnections(db, me)).toEqual([]);
    expect(calls.some((c) => c.includes("/revoke"))).toBe(true);
    expect((await client.query<{ status: string }>("SELECT status FROM email_entries")).rows).toEqual([{ status: "added" }]);
  });

  it("reads two Gmail accounts for one member, each kept apart", async () => {
    await saveConnection(db, me, "partner@gmail.test", "second-secret");
    mailbox = [{ id: "m1", subject: "Transaction alert", text: "A purchase of $5.00 was made with your card ending in 4321." }];
    second = [{ id: "p1", subject: "Transaction alert", text: "A purchase of $8.00 was made with your card ending in 4321." }];
    expect((await getConnections(db, me)).map((c) => c.email).sort()).toEqual(["partner@gmail.test", "u@gmail.test"]);
    expect(await syncEveryone(db)).toBe(2);
    expect((await listEntries(db, me)).map((e) => [e.mailbox, e.amount]).sort()).toEqual([["partner@gmail.test", 8], ["u@gmail.test", 5]]);
    // Connecting the same address again refreshes it instead of adding a copy.
    await saveConnection(db, me, "partner@gmail.test", "second-secret");
    expect(await getConnections(db, me)).toHaveLength(2);
    // Removing one leaves the other, and what it found, alone.
    await removeConnection(db, me, "partner@gmail.test");
    expect((await getConnections(db, me)).map((c) => c.email)).toEqual(["u@gmail.test"]);
    expect((await listEntries(db, me)).map((e) => e.mailbox)).toEqual(["u@gmail.test"]);
  });

  it("keeps checking one Gmail when the other stops working", async () => {
    await saveConnection(db, me, "partner@gmail.test", "second-secret");
    mailbox = [{ id: "m1", subject: "Transaction alert", text: "A purchase of $5.00 was made with your card ending in 4321." }];
    secondError = "invalid_grant";
    expect(await syncMember(db, me)).toBe(1);
    const errors = Object.fromEntries((await getConnections(db, me)).map((c) => [c.email, c.lastError]));
    expect(errors["u@gmail.test"]).toBeNull();
    expect(errors["partner@gmail.test"]).toMatch(/Connect Gmail again/);
  });

  it("does not withdraw Google access another member still relies on", async () => {
    await saveConnection(db, other, "u@gmail.test", "refresh-secret");
    await removeConnection(db, me, "u@gmail.test");
    expect(calls.some((c) => c.includes("/revoke"))).toBe(false);
    expect(await getConnections(db, other)).toHaveLength(1);
  });

  it("keeps the original of a foreign amount in the note, and matches a bank account", async () => {
    await client.exec(`INSERT INTO app_settings(workspace_id,currency_code) VALUES ('w','CAD') ON CONFLICT (workspace_id) DO UPDATE SET currency_code='CAD';
      INSERT INTO accounts(id,workspace_id,name,type) VALUES ('b2','w','Savings 7788','bank');`);
    mailbox = [
      { id: "f1", subject: "Transaction alert", text: "A purchase of AED 150.00 was made at DUNE CAFE with your card ending in 4321." },
      { id: "f2", subject: "Account alert", text: "$40.00 was withdrawn from your account ending in 7788 on 09/12/2026." },
    ];
    expect(await syncMember(db, me)).toBe(2);
    expect((await listEntries(db, me)).map((e) => [e.kind, e.amount, e.merchant, e.accountId, e.date])).toEqual([
      ["purchase", null, "DUNE CAFE (AED 150.00)", "c1", "2026-12-10"], ["purchase", 40, "", "b2", "2026-12-09"]]);
  });

  it("reads an HTML-only email", () => {
    expect(htmlToText("<style>p{}</style><p>Amount:&nbsp;&#36;12.00</p><div>Tom &amp; Co</div>")).toBe("Amount: $12.00\nTom & Co");
  });
});
