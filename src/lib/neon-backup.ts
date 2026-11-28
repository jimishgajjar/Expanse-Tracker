/**
 * Daily restore points on Neon, for plans without scheduled snapshots.
 *
 * Each run makes a branch named `auto-backup-YYYY-MM-DD` from the default branch (no compute,
 * so it costs storage only) and removes the oldest auto backups beyond `keep`. It never touches
 * a branch it did not create: only names matching the auto-backup pattern are considered.
 *
 * Needs NEON_API_KEY and NEON_PROJECT_ID in the server environment. Without them it reports
 * "skipped" so the rest of the daily job carries on.
 */
const PREFIX = "auto-backup-";
const NAME = /^auto-backup-(\d{4}-\d{2}-\d{2})$/;
const API = "https://console.neon.tech/api/v2";

export type BackupResult =
  | { status: "skipped"; reason: string }
  | { status: "ok"; created: string | null; removed: string[] }
  | { status: "error"; error: string };

type Branch = { id: string; name: string; default?: boolean; primary?: boolean };

export async function runNeonBackup(opts: {
  apiKey?: string;
  projectId?: string;
  keep?: number;
  now?: Date;
  fetcher?: typeof fetch;
} = {}): Promise<BackupResult> {
  const apiKey = opts.apiKey ?? process.env.NEON_API_KEY;
  const projectId = opts.projectId ?? process.env.NEON_PROJECT_ID;
  if (!apiKey || !projectId) return { status: "skipped", reason: "NEON_API_KEY and NEON_PROJECT_ID are not set" };
  const keep = Math.max(1, Math.min(30, opts.keep ?? Number(process.env.NEON_BACKUP_KEEP ?? 7)));
  const f = opts.fetcher ?? fetch;
  const day = (opts.now ?? new Date()).toISOString().slice(0, 10);
  const call = async (path: string, init?: RequestInit) => {
    const res = await f(`${API}/projects/${encodeURIComponent(projectId)}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json", "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Neon API ${init?.method ?? "GET"} ${path} returned ${res.status}`);
    return res.json() as Promise<Record<string, unknown>>;
  };

  try {
    const list = ((await call("/branches")).branches ?? []) as Branch[];
    const name = PREFIX + day;
    let created: string | null = null;
    if (!list.some((b) => b.name === name)) {
      // No `endpoints`: the branch is a restore point only, with no compute to pay for.
      await call("/branches", { method: "POST", body: JSON.stringify({ branch: { name } }) });
      created = name;
      list.push({ id: "", name });
    }
    // Newest first; everything after the first `keep` goes, oldest included.
    const autos = list
      .filter((b) => NAME.test(b.name) && !b.default && !b.primary)
      .sort((a, b) => b.name.localeCompare(a.name));
    const removed: string[] = [];
    for (const b of autos.slice(keep).filter((x) => x.id)) {
      await call(`/branches/${encodeURIComponent(b.id)}`, { method: "DELETE" });
      removed.push(b.name);
    }
    return { status: "ok", created, removed };
  } catch (e) {
    return { status: "error", error: e instanceof Error ? e.message : "Backup failed" };
  }
}
