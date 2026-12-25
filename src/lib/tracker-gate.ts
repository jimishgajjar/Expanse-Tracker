const LOCKED = "data-tracker-locked";
const OFFLINE = "data-tracker-offline";
/** A little longer than the access check's own 8 second limit. */
export const GATE_MS = 10_000;

const refuse = () => new Error("Reopen the tracker before continuing.");

/**
 * The page locks for a moment while it re-checks access: in a new tab, when shown again and when coming
 * back online. A request made during that check waits for the answer instead of failing.
 * Nothing is sent unless the check passes for the same tracker. If it fails, takes too long
 * or the caller cancels, the request is refused and never sent later.
 */
export function waitForTracker(root: HTMLElement, sameView: () => boolean, signal?: AbortSignal | null, limit = GATE_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: unknown) => {
      observer.disconnect();
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancelled);
      if (error) reject(error); else resolve();
    };
    const cancelled = () => finish(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    const observer = new MutationObserver((changes) => {
      if (!root.hasAttribute(LOCKED)) finish(sameView() ? undefined : refuse());
      // The check sets this each time it fails, even when an older failure already had.
      else if (changes.some((c) => c.attributeName === OFFLINE) && root.hasAttribute(OFFLINE)) finish(refuse());
    });
    const timer = setTimeout(() => finish(refuse()), limit);
    observer.observe(root, { attributes: true, attributeFilter: [LOCKED, OFFLINE] });
    signal?.addEventListener("abort", cancelled);
    if (signal?.aborted) cancelled();
    else if (!root.hasAttribute(LOCKED)) finish(sameView() ? undefined : refuse());
  });
}
