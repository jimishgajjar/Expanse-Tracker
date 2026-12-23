import { afterEach, beforeEach, expect, it, vi } from "vitest";
import webpush from "web-push";

const pair = webpush.generateVAPIDKeys(), other = webpush.generateVAPIDKeys();

async function setupWith(privateKey: string | undefined) {
  vi.resetModules();
  vi.stubEnv("VAPID_PUBLIC_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", pair.publicKey);
  vi.stubEnv("VAPID_PRIVATE_KEY", privateKey ?? "");
  return import("../push");
}

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => { log = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("accepts the right key, even with a stray space, line break or quotes", async () => {
  for (const key of [pair.privateKey, pair.privateKey + "\n", " " + pair.privateKey + " ", '"' + pair.privateKey + '"']) {
    const push = await setupWith(key);
    expect(push.pushSetup()).toBe("ready");
    expect(push.pushConfigured()).toBe(true);
  }
  expect(log).not.toHaveBeenCalled();
});

it("reports a wrong key instead of failing silently, without logging it", async () => {
  for (const [key, expected] of [[undefined, "missing"], [pair.publicKey, "invalid"], ["nonsense", "invalid"], [other.privateKey, "mismatch"]] as const) {
    const push = await setupWith(key);
    expect(push.pushSetup()).toBe(expected);
    expect(await push.sendPushToSub({ endpoint: "https://push.example.test/x", p256dh: "k", auth: "a" }, { title: "t", body: "b" })).toEqual({ ok: false, gone: false });
    if (key) expect(JSON.stringify(log.mock.calls)).not.toContain(key);
  }
});
