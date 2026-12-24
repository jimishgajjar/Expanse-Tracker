import Link from "next/link";
import { Eye, Archive, Download, Mail, TriangleAlert, LifeBuoy } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { pilotAvailable } from "@/lib/pilot-release";
import { PageShell } from "@/components/page-shell";

function Topic({ icon: TopicIcon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border/70 py-5 first:border-t-0 first:pt-0">
      <span className="row-span-2 mt-0.5 grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground">
        <TopicIcon className="size-4" aria-hidden />
      </span>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <div className="page-prose space-y-2">{children}</div>
    </section>
  );
}

export default function Help() {
  return (
    <PageShell back={{ href: "/", label: "Overview" }} title="Privacy and help" description="How household records, exports and support work." width="narrow" touch>
      <div className="dashboard-panel p-4 sm:p-6">
        <Topic icon={Eye} title="Who can see records?">
          <p>People with access to a tracker can see that tracker’s shared activity. Check your selected tracker and its members before adding personal details. The operator handles the database and recovery copies.</p>
        </Topic>
        <Topic icon={Archive} title="What is retained?">
          <p>Saved entries, changes and reviews remain in the tracker. Closing a login can leave shared entries in trackers owned by other people. Encrypted recovery copies may retain older records until the operator removes those copies. Ask the operator about the retention period for your deployment.</p>
        </Topic>
        <Topic icon={Mail} title="If you connect Gmail">
          <p>Connecting Gmail is optional. With your permission, Expense Tracker gets read-only access and searches for emails about card and bank account activity: purchases, refunds, payments, transfers, money in and statements. It cannot send, change or delete email.</p>
          <p>For each bank email it finds, it keeps the sender, subject, date, type, amount, shop, the last four card or account digits and any payment due date and minimum. It does not keep the text of the email. Your Gmail address and an encrypted access token are stored so it can check once a day and when you ask. Only you can see these emails in the app, and nothing joins your tracker until you add it.</p>
          <p>Gmail data is used only to suggest entries for you. It is not sold, used for advertising, sent to AI services or used to train AI. Expense Tracker’s use of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" className="text-link">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          <p>Disconnect at any time on the Card emails page. That deletes the access token and every suggestion still waiting. Entries you added stay in your tracker, along with the details of emails you already added or ignored. You can also remove access from your <a href="https://myaccount.google.com/connections" className="text-link">Google Account</a>.</p>
        </Topic>
        <Topic icon={Download} title="Export or close an account">
          <p>In Settings, export every tracker you need and open the files to check them. Large activity histories can be downloaded in parts. To close a login, use Delete my account and confirm with your current password. Resolve shared ownership and pending invitations first.</p>
          <Link href="/?tab=settings" className="text-link text-sm">Open Settings</Link>
        </Topic>
        <Topic icon={TriangleAlert} title="Current limitations">
          <p>Manual records and reviewed file imports are separate from bank connections. Live bank sync is unavailable in this pilot. Forecasts depend on the amounts and dates entered. Offline mobile behavior still needs verification on a physical phone.</p>
        </Topic>
        <Topic icon={LifeBuoy} title="Report a problem">
          <p>If an amount or household access looks wrong, pause the affected task. Keep the reference shown on the error screen. Share the steps you took with the pilot operator and leave out bank details, financial records and passwords.</p>
          {pilotAvailable() && <Link href="/feedback" className="text-link text-sm">Send private pilot feedback</Link>}
        </Topic>
      </div>
    </PageShell>
  );
}
