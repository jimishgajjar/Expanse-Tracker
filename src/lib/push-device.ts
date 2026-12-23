/** This browser's own push sign-up. Browser-only; the server half is push-actions.ts. */
type Saved = { endpoint: string; p256dh: string; auth: string };
type Server = { save: (sub: Saved) => Promise<{ ok: boolean }>; remove: (endpoint: string) => Promise<{ ok: boolean }> };

export function keyBytes(base64: string): Uint8Array {
  const raw = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** A sign-up belongs to the server key it was made with; after a key change it can never receive again. */
export function madeWithKey(sub: PushSubscription, key: string): boolean {
  const used = sub.options?.applicationServerKey;
  if (!used) return true; // Not reported by this browser, so there is nothing to compare.
  const a = new Uint8Array(used), b = keyBytes(key);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** Sign this browser up, replacing a sign-up made with an older key. Throws if the browser refuses. */
export async function signUpDevice(reg: ServiceWorkerRegistration, key: string, server: Server): Promise<boolean> {
  const old = await reg.pushManager.getSubscription();
  if (old && !madeWithKey(old, key)) {
    await old.unsubscribe();
    await server.remove(old.endpoint);
  }
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource });
  const keys = sub.toJSON().keys;
  if (!keys?.p256dh || !keys?.auth) return false;
  return (await server.save({ endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth })).ok;
}

let checking: Promise<boolean> | undefined;

/** Whether this device can receive, renewing an outdated sign-up without asking again. Calls made
 * meanwhile share one answer: two renewals at once would leave a dead device on the list. */
export function deviceReady(reg: ServiceWorkerRegistration, key: string, granted: boolean, server: Server): Promise<boolean> {
  return (checking ??= checkDevice(reg, key, granted, server).finally(() => { checking = undefined; }));
}

async function checkDevice(reg: ServiceWorkerRegistration, key: string, granted: boolean, server: Server): Promise<boolean> {
  const sub = await reg.pushManager.getSubscription();
  // A browser can drop a temporary permission but keep the subscription, and then shows nothing.
  if (!sub || !granted) return false;
  return madeWithKey(sub, key) || signUpDevice(reg, key, server);
}
