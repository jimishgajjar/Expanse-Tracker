"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { savePushSubscription, removePushSubscription } from "@/lib/push-actions";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const subscribeSupport = () => () => {};
const getSupport = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID;

export function NotificationsToggle({ onEnabled }: { onEnabled?: () => void }) {
  const supported = useSyncExternalStore(subscribeSupport, getSupport, () => null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID;
    if (!ok) return;
    navigator.serviceWorker.register("/sw.js")
      .then((reg) => reg.pushManager.getSubscription())
      // A browser can drop a temporary permission but keep the subscription, and then shows nothing.
      .then((sub) => setEnabled(!!sub && Notification.permission === "granted"))
      .catch(() => {});
  }, []);

  async function enable() {
    setBusy(true); setProblem("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setProblem(perm === "denied"
          ? "This browser is blocking notifications for this site. Press the icon beside the web address, set Notifications to Allow, then try again."
          : "Notifications are still off because the browser’s question wasn’t answered. Try again and press Allow. If no question appears, press the icon beside the web address and allow notifications there.");
        return;
      }
      let sub: PushSubscription;
      try {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID!) as BufferSource });
      } catch {
        // Brave ships with its push service switched off, so subscribing fails even after Allow.
        setProblem("brave" in navigator
          ? "Brave has its notification service turned off. Open brave://settings/privacy, turn on “Use Google services for push messaging”, restart Brave, then try again."
          : "This browser couldn’t connect to its notification service. Check your connection and try again.");
        return;
      }
      const keys = sub.toJSON().keys;
      if (!keys?.p256dh || !keys?.auth) { toast.error("Couldn't read subscription keys."); return; }
      const res = await savePushSubscription({ endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth });
      if (res.ok) { setEnabled(true); onEnabled?.(); toast.success("Notifications enabled on this device."); }
      else toast.error("Couldn't save the subscription.");
    } catch {
      toast.error("Couldn't enable notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      setEnabled(false);
      toast.success("Notifications disabled on this device.");
    } catch {
      toast.error("Couldn't disable notifications.");
    } finally {
      setBusy(false);
    }
  }

  if (supported === false) {
    return <p className="text-xs text-muted-foreground">Push notifications aren&apos;t available in this browser{!VAPID ? " (not configured)" : ""}. On iPhone, add this site to your Home Screen first.</p>;
  }

  return (
    <div className="space-y-2">
    <Button type="button" variant="outline" size="sm" className="w-full" onClick={enabled ? disable : enable} disabled={busy || supported === null}>
      {enabled ? <><BellOff className="size-4" /> Turn off notifications on this device</> : <><Bell className="size-4" /> Enable phone / desktop notifications</>}
    </Button>
    <p role="status" className="text-xs text-destructive empty:hidden">{problem}</p>
    </div>
  );
}
