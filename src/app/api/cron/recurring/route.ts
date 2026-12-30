import { NextResponse } from "next/server";
import { processAllRecurring } from "@/lib/queries";
import { checkBudgetAlerts, sendCardReminders, sendMonthlyDigests, sendPaydayNotices } from "@/lib/cron-tasks";
import { runNeonBackup, type BackupResult } from "@/lib/neon-backup";
import { getDb } from "@/lib/db";
import { gmailConfigured } from "@/lib/gmail/google";
import { syncEveryone, type Found } from "@/lib/gmail/inbox";
import { alertBrokenMailboxes, notifyNewEmails } from "@/lib/gmail/notices";
import { computerBackupCheck, dailyJobFinished, reportProblems, type Check } from "@/lib/problem-alerts";

export const dynamic = "force-dynamic";

// Posts any due recurring transactions across every workspace. Scheduled by
// Vercel Cron (see vercel.json). When CRON_SECRET is set, the request must carry
// `Authorization: Bearer <CRON_SECRET>` — Vercel adds this header automatically.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === "production" && !secret) return new NextResponse("Cron is not configured", { status: 503 });
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const checks: Check[] = [];
  /** One step that fails is reported and never stops the others. */
  async function step<T>(key: string, label: string, run: () => Promise<T>, otherwise: T): Promise<T> {
    try {
      const value = await run();
      checks.push({ key, label, ok: true });
      return value;
    } catch (error) {
      // Database errors can carry financial details, so the alert email only names the step.
      console.error(`Daily job: ${label} failed`, error);
      checks.push({ key, label, ok: false, detail: "Did not finish today. It is tried again tomorrow." });
      return otherwise;
    }
  }
  const created = await step("recurring", "Repeating entries", processAllRecurring, 0);
  const digests = await step("digests", "Monthly summaries", () => sendMonthlyDigests(), 0);
  const budgetAlerts = await step("budgets", "Budget alerts", () => checkBudgetAlerts(), 0);
  const moneyOk = checks.every((c) => c.ok);
  const cardReminders = await step("cards", "Card reminders", () => sendCardReminders(), 0);
  // After repeating entries, so pay that was just posted is seen.
  const paydays = await step("payday", "Payday notices", () => sendPaydayNotices(), 0);
  // Before Gmail, which can be slow, so a restore point is always made.
  const backup = await runNeonBackup().catch((): BackupResult => ({ status: "error", error: "Backup failed" }));
  if (backup.status === "error") console.error("Daily Neon restore point failed", backup.error);
  if (backup.status !== "skipped") checks.push({ key: "restore-point", label: "Daily database backup", ok: backup.status === "ok", detail: backup.status === "error" ? backup.error : undefined });
  let cardEmails = 0;
  if (gmailConfigured()) {
    const found: Found[] = await step("gmail", "Bank email check", async () => syncEveryone(await getDb()), []);
    cardEmails = found.reduce((n, f) => n + f.found, 0);
    await step("gmail-notices", "Bank email notices", async () => {
      await notifyNewEmails(found);
      await alertBrokenMailboxes(await getDb());
    }, undefined);
  }
  try {
    const db = await getDb();
    const computer = await computerBackupCheck(db);
    if (computer) checks.push(computer);
    await reportProblems(db, checks);
    await dailyJobFinished(db);
  } catch (error) {
    console.error("Daily job: could not report problems", error);
  }
  const failed = checks.filter((c) => !c.ok).map((c) => c.key);
  if (!moneyOk) return NextResponse.json({ ok: false, error: "Scheduled processing failed. Retry the job.", failed }, { status: 500 });
  return NextResponse.json({ ok: true, created, digests, budgetAlerts, cardReminders, paydays, cardEmails, backup, failed });
}
