import { beforeEach, expect, it, vi } from "vitest";
import webpush from "web-push";
import { deviceReady, keyBytes, signUpDevice } from "../push-device";

const current = webpush.generateVAPIDKeys().publicKey, older = webpush.generateVAPIDKeys().publicKey;
const server = { save: vi.fn(), remove: vi.fn() };
let held: ReturnType<typeof device> | null, made: number;

function device(key: string, endpoint: string) {
  return { endpoint, options: { applicationServerKey: keyBytes(key).buffer }, toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }), unsubscribe: async () => { held = null; return true; } };
}
const reg = { pushManager: {
  getSubscription: async () => held,
  // Browsers refuse a second key while a sign-up made with another one exists.
  subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
    const key = Buffer.from(applicationServerKey).toString("base64url");
    if (held && Buffer.from(held.options.applicationServerKey as ArrayBuffer).toString("base64url") !== key) throw new Error("InvalidStateError");
    return (held ??= device(key, "new-" + ++made));
  },
} } as unknown as ServiceWorkerRegistration;

beforeEach(() => { held = null; made = 0; server.save.mockReset().mockResolvedValue({ ok: true }); server.remove.mockReset().mockResolvedValue({ ok: true }); });

it("renews a sign-up made with an older key and forgets the old one", async () => {
  held = device(older, "old");
  expect(await deviceReady(reg, current, true, server)).toBe(true);
  expect(server.remove).toHaveBeenCalledWith("old");
  expect(server.save).toHaveBeenCalledWith({ endpoint: "new-1", p256dh: "p", auth: "a" });
});

it("renews once when asked twice at the same time", async () => {
  held = device(older, "old");
  expect(await Promise.all([deviceReady(reg, current, true, server), deviceReady(reg, current, true, server)])).toEqual([true, true]);
  expect(server.save).toHaveBeenCalledTimes(1);
});

it("leaves a current sign-up alone, and never signs up a device that did not ask", async () => {
  expect(await deviceReady(reg, current, true, server)).toBe(false);
  held = device(current, "same");
  expect(await deviceReady(reg, current, true, server)).toBe(true);
  held = device(older, "old");
  expect(await deviceReady(reg, current, false, server)).toBe(false);
  expect(server.save).not.toHaveBeenCalled();
  expect(server.remove).not.toHaveBeenCalled();
});

it("replaces an older sign-up when Enable is pressed, and reports a failed save", async () => {
  held = device(older, "old");
  expect(await signUpDevice(reg, current, server)).toBe(true);
  expect(server.remove).toHaveBeenCalledWith("old");
  server.save.mockResolvedValue({ ok: false });
  expect(await signUpDevice(reg, current, server)).toBe(false);
});
