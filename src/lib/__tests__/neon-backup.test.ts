import { expect, it } from "vitest";
import { runNeonBackup } from "../neon-backup";

function fakeNeon(names: string[]) {
  const branches = names.map((name, i) => ({ id: `br-${i}`, name, default: name === "production" }));
  const calls: string[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.replace(/^.*\/projects\/p/, "")}`);
    if (method === "POST") branches.push({ id: "br-new", name: JSON.parse(String(init?.body)).branch.name, default: false });
    if (method === "DELETE") {
      const id = url.split("/").pop();
      branches.splice(branches.findIndex((b) => b.id === id), 1);
    }
    return new Response(JSON.stringify({ branches }), { status: 200 });
  }) as typeof fetch;
  return { fetcher, calls, branches };
}

const now = new Date("2026-11-27T06:00:00Z");

it("skips quietly when Neon is not configured", async () => {
  expect((await runNeonBackup({ apiKey: "", projectId: "" })).status).toBe("skipped");
});

it("creates today's restore point and keeps only the newest auto backups", async () => {
  const neon = fakeNeon(["production", "backup-before-ledger-tidy-2026-11-24", "auto-backup-2026-11-24", "auto-backup-2026-11-25", "auto-backup-2026-11-26"]);
  const r = await runNeonBackup({ apiKey: "k", projectId: "p", keep: 2, now, fetcher: neon.fetcher });
  expect(r).toEqual({ status: "ok", created: "auto-backup-2026-11-27", removed: ["auto-backup-2026-11-25", "auto-backup-2026-11-24"] });
  // Hand-made backups and the production branch are never touched.
  expect(neon.branches.map((b) => b.name).sort()).toEqual(["auto-backup-2026-11-26", "auto-backup-2026-11-27", "backup-before-ledger-tidy-2026-11-24", "production"]);
});

it("does not create a second branch on the same day", async () => {
  const neon = fakeNeon(["production", "auto-backup-2026-11-27"]);
  const r = await runNeonBackup({ apiKey: "k", projectId: "p", keep: 7, now, fetcher: neon.fetcher });
  expect(r).toEqual({ status: "ok", created: null, removed: [] });
  expect(neon.calls.some((c) => c.startsWith("POST"))).toBe(false);
});

it("reports an API failure instead of throwing", async () => {
  const fetcher = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
  const r = await runNeonBackup({ apiKey: "bad", projectId: "p", now, fetcher });
  expect(r.status).toBe("error");
});
