import { requestBaseUrl } from "./base-url";
import { emailConfigured, sendEmail } from "./email";
import { escapeHtml, renderEmail } from "./email-template";
import { hostedHouseholdEnabled } from "./household-features";
import { personalPreviewEnabled } from "./personal-preview";
import { rateLimit } from "./rate-limit";

const DAY = 24 * 60 * 60 * 1000;
/** Names are typed by people: one line, and not long enough to carry a message of their own. */
const short = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * Tell somebody they were invited. This always goes out, unlike the notifications people turn on
 * themselves: a new person can't have turned anything on yet. Returns whether it was handed over.
 */
export async function sendInviteEmail(invite: {
  to: string; from: { id: string; name: string; email: string }; tracker: string; hasAccount: boolean;
}): Promise<boolean> {
  if (!emailConfigured() || personalPreviewEnabled()) return false;
  // A staged rehearsal can contact only its explicitly designated test recipient.
  if (process.env.HOUSEHOLD_RELEASE === "staging" && hostedHouseholdEnabled()
    && invite.to !== process.env.M7_TEST_EMAIL?.trim().toLowerCase()) return false;
  try {
    // Anyone can type any address here, so neither one person nor one inbox can be used for many emails.
    if (!(await rateLimit(`invite-to:${invite.to}`, 3, DAY)).ok) return false;
    if (!(await rateLimit(`invite-from:${invite.from.id}`, 20, DAY)).ok) return false;
    const base = await requestBaseUrl();
    const who = short(invite.from.name) || invite.from.email, tracker = short(invite.tracker);
    const sender = who === invite.from.email ? who : `${who} (${invite.from.email})`;
    return await sendEmail(invite.to, `${who} shared a tracker with you`, renderEmail({
      heading: `Join ${tracker}`,
      preheader: `${who} shared ${tracker} with you in Expense Tracker.`,
      intro: `${escapeHtml(sender)} shared the tracker <strong>${escapeHtml(tracker)}</strong> with you. ` + (invite.hasAccount
        ? `Sign in with ${escapeHtml(invite.to)} to see it. If another tracker opens, choose ${escapeHtml(tracker)} from the menu at the top.`
        : `Create your account with ${escapeHtml(invite.to)}, the address this was sent to, and you'll be added to it. Already have an account? Sign in with this address instead.`),
      cta: invite.hasAccount ? { label: "Open Expense Tracker", url: `${base}/login` } : { label: "Create your account", url: `${base}/signup` },
      footnote: "If you don't know this person, you can ignore this email.",
    }));
  } catch (e) {
    console.error("[email] invite failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
