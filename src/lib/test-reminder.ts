"use server";

import { getCurrentUser } from "./session";
import { getActiveWorkspaceId } from "./workspace";
import { notifyWorkspace } from "./notify";

const last = new Map<string, number>();

/**
 * Send one reminder to the person asking, the same way a real bill reminder travels, so they
 * can see that it arrives. Returns how many places it went to: 0 means nothing is turned on,
 * or the server can't send.
 */
export async function sendTestReminder(): Promise<{ ok: true; sent: number } | { ok: false; error: string }> {
  try {
    const [workspace, user] = await Promise.all([getActiveWorkspaceId(), getCurrentUser()]);
    if (!workspace || !user) return { ok: false, error: "You're not signed in." };
    const now = Date.now();
    if (now - (last.get(user.id) ?? 0) < 60_000) return { ok: false, error: "A test was just sent. Wait a minute before sending another." };
    last.set(user.id, now);
    const sent = await notifyWorkspace(workspace, {
      topic: "upcoming", only: user.id,
      title: "Test reminder from Expense Tracker",
      body: "This is a test. Bill and card reminders will reach you the same way.",
      heading: "Your reminders work",
      intro: "This is a test you asked for. Bill and card reminders will reach you the same way.",
      ctaLabel: "Open settings", url: "/?tab=settings", tag: `test-${user.id}`,
    });
    return { ok: true, sent };
  } catch {
    return { ok: false, error: "Couldn't send the test. Try again." };
  }
}
