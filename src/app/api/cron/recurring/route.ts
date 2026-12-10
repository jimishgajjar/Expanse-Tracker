import { NextResponse } from "next/server";
import { processAllRecurring } from "@/lib/queries";
import { checkBudgetAlerts, sendCardReminders, sendMonthlyDigests } from "@/lib/cron-tasks";
import { runNeonBackup } from "@/lib/neon-backup";
import { getDb } from "@/lib/db";
import { gmailConfigured } from "@/lib/gmail/google";
import { syncEveryone } from "@/lib/gmail/inbox";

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
  try {
    const created = await processAllRecurring();
    const digests = await sendMonthlyDigests();
    const budgetAlerts = await checkBudgetAlerts();
    // Card reminders arrive with migration 0038; before it is applied this is skipped, not fatal.
    const cardReminders = await sendCardReminders().catch((error) => { console.error("Card reminders failed", error); return 0; });
    // Card emails arrive with migration 0041; a mailbox that fails is skipped, never fatal.
    const cardEmails = gmailConfigured() ? await syncEveryone(await getDb()).catch((error) => { console.error("Card email check failed", error); return 0; }) : 0;
    // A failed restore point is reported but never blocks the money jobs above.
    const backup = await runNeonBackup();
    if (backup.status === "error") console.error("Daily Neon restore point failed", backup.error);
    return NextResponse.json({ ok: true, created, digests, budgetAlerts, cardReminders, cardEmails, backup });
  } catch (error) {
    console.error("Scheduled financial processing failed", error);
    return NextResponse.json({ ok: false, error: "Scheduled processing failed. Retry the job." }, { status: 500 });
  }
}
