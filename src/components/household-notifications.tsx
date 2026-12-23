"use client";

import { useEffect, useState } from "react";
import { deliveryChannels, type DeliveryChannel, type NotificationOptions, type NotificationTopic } from "@/lib/notification-options";
import { useSettings } from "./settings-provider";
import { NotificationsToggle } from "./notifications-toggle";
import { sendTestReminder } from "@/lib/test-reminder";

export function HouseholdNotifications() {
  const {workspace,actor} = useSettings();
  if (!workspace) return <p className="text-xs text-muted-foreground">Open a tracker to choose your notifications.</p>;
  return <NotificationChoices key={workspace + ":" + actor} workspace={workspace} />;
}

function NotificationChoices({workspace}: {workspace:string}) {
  const url = "/api/mobile/notification-preferences?workspace=" + encodeURIComponent(workspace);
  const [data,setData] = useState<NotificationOptions>();
  const [attempt,setAttempt] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [status,setStatus] = useState("");
  const [test,setTest] = useState("");
  async function sendTest() {
    setBusy(true); setTest("");
    try {
      const result = await sendTestReminder();
      if (!result.ok) { setTest(result.error); return; }
      const {email,push} = result.report;
      const keys = result.setup === "ready" ? "" : result.setup === "missing"
        ? "Browser notifications are not set up on the server: a key is missing."
        : "Browser notifications can’t be sent because the server’s private key is wrong. Your devices are fine.";
      const lines = [
        email.accepted && "Email sent. It can take a minute to arrive; check your spam folder too.",
        email.failed && "The email could not be sent. The email service refused it.",
        push.accepted && `Notification sent to ${push.accepted} ${push.accepted === 1 ? "device" : "devices"}.`,
        push.failed && `${push.failed} ${push.failed === 1 ? "device" : "devices"} could not be reached. Turn notifications off and on again there.`,
        keys,
        !keys && !push.accepted && !push.failed && (email.accepted || email.failed) && "No notification was sent, because no device has notifications turned on or Push is off above.",
      ].filter(Boolean);
      setTest(lines.length ? lines.join(" ") : "Nothing was sent. Turn on Email or Push for “Upcoming bills, card payments and income” above, then try again. Push also needs notifications enabled on this device.");
    } catch { setTest("Couldn’t send the test. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch(url,{cache:"no-store",signal:controller.signal}).then(async response => {
      if (!response.ok) throw Error();
      const options: NotificationOptions = await response.json();
      if (!controller.signal.aborted) setData(options);
    }).catch(() => { if (!controller.signal.aborted) setError("Couldn’t load your choices."); });
    return () => controller.abort();
  },[url,attempt]);

  async function save(topic:NotificationTopic, channel:DeliveryChannel, enabled:boolean) {
    setBusy(true); setStatus("");
    try {
      const response = await fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic,channel,enabled})});
      if (!response.ok) throw Error();
      setData(await response.json());
      setStatus("Choice saved.");
    } catch {
      setError("Couldn’t confirm this change. Reload your choices to check.");
    } finally { setBusy(false); }
  }

  if (error) return <div className="space-y-2 text-xs"><p role="alert">{error}</p><button type="button" className="text-brand underline"
    onClick={() => {setError("");setData(undefined);setAttempt(n => n+1);}}>Reload choices</button></div>;
  if (!data) return <p role="status" className="text-xs text-muted-foreground">Loading your choices…</p>;
  const upcoming = data.choices.find(row => row.topic === "upcoming");
  const off = upcoming && !upcoming.email && !upcoming.push;
  return <div className="space-y-3">
    {off && <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3">
      <p className="text-sm font-medium">Bill reminders are off</p>
      <p className="text-xs text-muted-foreground">Get a message before bills and card payments are due.</p>
      {data.emailVerified && <button type="button" disabled={busy} onClick={() => void save("upcoming","email",true)}
        className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50">Email me before bills are due</button>}
    </div>}
    <p className="text-xs text-muted-foreground">Invitation choices apply across your account. Other choices apply only to this household. Mentions notify you when someone selects you in a shared transaction comment.</p>
    <table className="w-full text-left text-xs">
      <caption className="sr-only">Your reminders and delivery channels</caption>
      <thead><tr className="border-b text-muted-foreground"><th scope="col" className="py-2 font-medium">Notification</th>
        <th scope="col" className="text-center font-medium">Email</th><th scope="col" className="text-center font-medium">Push</th></tr></thead>
      <tbody>{data.choices.map(row => <tr key={row.topic} className="border-b border-border/60">
        <th scope="row" className="py-2 font-medium">{row.label}</th>
        {deliveryChannels.map(channel => <td key={channel} className="text-center"><label className="inline-flex min-h-9 min-w-9 items-center justify-center">
          <input type="checkbox" className="size-4 accent-brand" aria-label={row.label+" by "+channel} checked={row[channel]}
            disabled={busy || (channel === "email" && !data.emailVerified && !row.email)} onChange={event => void save(row.topic,channel,event.target.checked)} />
        </label></td>)}
      </tr>)}</tbody>
    </table>
    {!data.emailVerified && <p className="text-xs text-muted-foreground">Verify your account email to receive email updates.</p>}
    <p className="text-xs text-muted-foreground">{data.preview ? "Local preview saves these choices without sending email or push." : "Push uses the devices you enable. Lock-screen notices keep amounts and account details private."}</p>
    <NotificationsToggle onEnabled={() => { if (!data.choices.some(row => row.push)) void save("upcoming","push",true); }} />
    <div className="space-y-1.5">
      <button type="button" disabled={busy} onClick={() => void sendTest()} className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50">Send me a test reminder</button>
      {test && <p role="status" className="text-xs text-muted-foreground">{test}</p>}
    </div>
    <span role="status" className="text-xs text-muted-foreground">{busy ? "Saving…" : status}</span>
  </div>;
}
