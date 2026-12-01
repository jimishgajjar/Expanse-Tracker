import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { waitForTracker } from "../tracker-gate";

// A small stand-in for <html> and its observer, so the rules run without a browser.
let attrs: Set<string>, notify: ((c: { attributeName: string }[]) => void) | null;
const root = { hasAttribute: (n: string) => attrs.has(n) } as unknown as HTMLElement;
const set = (n: string) => { attrs.add(n); notify?.([{ attributeName: n }]); };
const unset = (n: string) => { attrs.delete(n); notify?.([{ attributeName: n }]); };
const LOCKED = "data-tracker-locked", OFFLINE = "data-tracker-offline";

beforeEach(() => {
  vi.useFakeTimers();
  attrs = new Set([LOCKED]);
  notify = null;
  vi.stubGlobal("MutationObserver", class {
    constructor(private fn: (c: { attributeName: string }[]) => void) {}
    observe() { notify = this.fn; }
    disconnect() { notify = null; }
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("waits for the check, then lets the request through", async () => {
  const sent = vi.fn();
  const p = waitForTracker(root, () => true).then(sent);
  await vi.advanceTimersByTimeAsync(3000);
  expect(sent).not.toHaveBeenCalled();
  unset(LOCKED);
  await p;
  expect(sent).toHaveBeenCalledOnce();
});

it("refuses when the tracker changed while it waited", async () => {
  const p = waitForTracker(root, () => false);
  unset(LOCKED);
  await expect(p).rejects.toThrow("Reopen the tracker");
});

it("refuses when the check fails, and a later unlock does not send it", async () => {
  const sent = vi.fn();
  const p = waitForTracker(root, () => true).then(sent);
  set(OFFLINE);
  await expect(p).rejects.toThrow("Reopen the tracker");
  unset(LOCKED);
  expect(sent).not.toHaveBeenCalled();
});

it("gives a fresh check its chance after an earlier failure", async () => {
  attrs.add(OFFLINE);
  const p = waitForTracker(root, () => true);
  set(LOCKED);
  unset(LOCKED);
  await expect(p).resolves.toBeUndefined();
});

it("gives up after the limit", async () => {
  const p = expect(waitForTracker(root, () => true, null, 500)).rejects.toThrow("Reopen the tracker");
  await vi.advanceTimersByTimeAsync(500);
  await p;
  expect(notify).toBeNull();
});

it("stops when the caller cancels, before or during the wait", async () => {
  const c = new AbortController();
  const p = waitForTracker(root, () => true, c.signal);
  c.abort();
  await expect(p).rejects.toMatchObject({ name: "AbortError" });
  await expect(waitForTracker(root, () => true, c.signal)).rejects.toMatchObject({ name: "AbortError" });
});
