// Tells the person who runs the site when something in the background stops working. One email when it
// breaks, a reminder every few days while it stays broken, and one when it works again.
import { sql } from "drizzle-orm";
import type { AppDb } from "./db";
import { sendEmail } from "./email";
import { renderEmail } from "./email-template";

export type Check = { key: string; label: string; ok: boolean; detail?: string };
const REMIND_DAYS = 3, COMPUTER_BACKUP_HOURS = 48, DAILY_JOB_HOURS = 27;
const DAILY = "daily-job";
const stamp = (d: Date) => sql`${d.toISOString()}::timestamp`;
const before = (d: Date, hours: number) => stamp(new Date(d.getTime() - hours * 3_600_000));

/** The backup made on the owner's own computer, which reports here after each verified run. Null when it was never set up. */
export async function computerBackupCheck(db: AppDb, now = new Date()): Promise<Check | null> {
  const r = (await db.execute(sql`SELECT max(verified_at)::date::text AS day, max(verified_at) < ${before(now, COMPUTER_BACKUP_HOURS)} AS late FROM backup_reports`)).rows[0] as { day: string | null; late: boolean | null };
  if (!r?.day) return null;
  return { key: "computer-backup", label: "Backup on your computer", ok: !r.late,
    detail: `The last good backup was on ${r.day}. Turn that computer on and sign in to Windows; the backup catches up by itself.` };
}

/** Remember how each check went, and email the site owner about anything newly broken, still broken or fixed. */
export async function reportProblems(db: AppDb, checks: Check[], now = new Date()): Promise<{ problems: number; emailed: boolean }> {
  const broken: Check[] = [], fixed: Check[] = [];
  let problems = 0;
  for (const c of checks) {
    const was = (await db.execute(sql`SELECT alerted_at IS NOT NULL AS told, alerted_at < ${before(now, REMIND_DAYS * 24 - 1)} AS again FROM job_health WHERE key=${c.key}`)).rows[0] as { told: boolean; again: boolean | null } | undefined;
    if (c.ok) {
      if (was?.told) fixed.push(c);
      await db.execute(sql`INSERT INTO job_health(key, ok_at) VALUES (${c.key}, ${stamp(now)})
        ON CONFLICT (key) DO UPDATE SET ok_at=excluded.ok_at, failing_since=NULL, alerted_at=NULL, detail=NULL`);
      continue;
    }
    problems++;
    if (!was?.told || was.again) broken.push(c);
    await db.execute(sql`INSERT INTO job_health(key, failing_since, detail) VALUES (${c.key}, ${stamp(now)}, ${c.detail?.slice(0, 300) ?? null})
      ON CONFLICT (key) DO UPDATE SET failing_since=coalesce(job_health.failing_since, excluded.failing_since), detail=excluded.detail`);
  }
  if (!broken.length && !fixed.length) return { problems, emailed: false };
  const to = process.env.ALERT_EMAIL?.trim();
  if (!to) {
    console.error("[alerts] ALERT_EMAIL is not set, so nobody was told:", broken.map((c) => c.key).join(", ") || "fixed");
    return { problems, emailed: false };
  }
  const title = broken.length === 1 ? `Problem: ${broken[0].label}` : broken.length ? `${broken.length} problems need a look` : `Working again: ${fixed.map((c) => c.label).join(", ")}`;
  const emailed = await sendEmail(to, title, renderEmail({
    preheader: title, heading: title,
    intro: broken.length ? "The daily check of your tracker found something that did not work. Your saved entries are not affected." : "The problem you were told about has cleared. There is nothing to do.",
    detail: { rows: [
      ...broken.map((c) => ({ label: c.label, value: c.detail ?? "Did not finish today." })),
      ...(broken.length ? fixed.map((c) => ({ label: c.label, value: "Working again" })) : []),
    ] },
    footnote: broken.length ? `You get this because you run this site. It repeats every ${REMIND_DAYS} days until it is fixed.` : "You get this because you run this site.",
  }));
  // Only a delivered email counts as told, so a failed one is tried again tomorrow.
  if (emailed) for (const c of broken) await db.execute(sql`UPDATE job_health SET alerted_at=${stamp(now)} WHERE key=${c.key}`);
  return { problems, emailed };
}

export async function dailyJobFinished(db: AppDb, now = new Date()): Promise<void> {
  await db.execute(sql`INSERT INTO job_health(key, ok_at) VALUES (${DAILY}, ${stamp(now)}) ON CONFLICT (key) DO UPDATE SET ok_at=excluded.ok_at`);
}
/** "late" when the daily job has not finished for over a day. It cannot report its own absence, so an outside check asks this. */
export async function dailyJobState(db: AppDb, now = new Date()): Promise<"ok" | "late" | "waiting"> {
  const r = (await db.execute(sql`SELECT ok_at < ${before(now, DAILY_JOB_HOURS)} AS late FROM job_health WHERE key=${DAILY}`)).rows[0] as { late: boolean } | undefined;
  return !r ? "waiting" : r.late ? "late" : "ok";
}
