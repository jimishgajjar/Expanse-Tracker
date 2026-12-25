import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getActiveWorkspace } from "@/lib/workspace";
import { getDb } from "@/lib/db";
import { getAccountsWithBalances, getCategories, getSettings } from "@/lib/queries";
import { gmailConfigured } from "@/lib/gmail/google";
import { getConnections, listEntries } from "@/lib/gmail/inbox";
import { PageShell } from "@/components/page-shell";
import { SettingsProvider } from "@/components/settings-provider";
import { EmailInbox } from "@/components/email-inbox";
import { EmailCheck } from "@/components/email-check";

export const dynamic = "force-dynamic";

const PROBLEMS: Record<string, string> = {
  cancelled: "Gmail was not connected: the Google screen was closed or permission was not given.",
  expired: "That connection attempt expired. Start again from this page.",
  google: "Google did not finish the connection. Make sure the Gmail box is ticked on Google's screen, then try again.",
  setup: "Gmail is not set up on this server yet.",
};

export default async function EmailInboxPage({ searchParams }: { searchParams: Promise<{ problem?: string; connected?: string }> }) {
  const [user, ws] = await Promise.all([getCurrentUser(), getActiveWorkspace()]);
  if (!user || !ws) redirect("/login");
  const { problem, connected } = await searchParams;
  const editor = ["owner", "member"].includes(ws.role);
  const shell = (children: React.ReactNode) => (
    <PageShell back={{ href: "/?tab=cards", label: "Credit cards" }} eyebrow={ws.name} title="Card emails"
      description="Connect your Gmail and the tracker reads your bank's emails: card and account payments, money in and new bills. Nothing is added until you approve it.">
      {children}
    </PageShell>
  );
  if (!editor) return shell(<p className="dashboard-panel page-section">Editing access is required to add entries from email.</p>);

  const member = { workspace: ws.id, user: user.id };
  const db = await getDb();
  // Before the database update is applied the tables are missing; show the page as not set up.
  const loaded = await Promise.all([getConnections(db, member), listEntries(db, member)]).catch(() => null);
  const [accounts, categories, settings] = await Promise.all([getAccountsWithBalances(), getCategories(), getSettings()]);
  return shell(
    <SettingsProvider workspace={ws.id} actor={user.id} currency={settings.currency} locale={settings.locale}>
      {gmailConfigured() && !!loaded?.[0].length && <EmailCheck scope={`${ws.id}:${user.id}`} />}
      <EmailInbox
        configured={gmailConfigured() && loaded !== null}
        connections={loaded?.[0] ?? []}
        entries={loaded?.[1] ?? []}
        accounts={accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, type: a.type }))}
        categories={categories.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, name: c.name }))}
        notice={connected ? "Gmail connected. The last 30 days of bank emails were checked." : ""}
        problem={problem ? PROBLEMS[problem] ?? "" : ""}
      />
    </SettingsProvider>,
  );
}
