"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { SCOPE_CHECK_PATH } from "@/lib/tracker-view";
import { markTabOpened, tabOpened } from "@/lib/tab-opened";

const TrackerReady = createContext(false);
export function useTrackerReady() {
  return useContext(TrackerReady);
}

export function TrackerBoundary({ viewKey, children }: { viewKey: string; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let latest = 0;
    let controller: AbortController | undefined;
    // Whether the person touched the page since the last check: that keeps the PIN from being asked again.
    let active = true;
    const touched = () => { active = true; };
    const root = document.documentElement;
    if (root.dataset.trackerDocument && root.dataset.trackerDocument !== viewKey) {
      root.setAttribute("data-tracker-locked", "");
      window.location.reload();
      return;
    }
    root.dataset.trackerDocument = viewKey;
    // The PIN screen shows nothing private, and it is where a new tab is sent to wait.
    if (location.pathname === "/unlock") return;
    function lock() {
      latest++;
      controller?.abort();
      root.setAttribute("data-tracker-locked", "");
      setReady(false);
    }
    async function check(conceal: boolean) {
      if (document.hidden) return lock();
      if (conceal) lock();
      controller?.abort();
      const probe = new AbortController();
      controller = probe;
      const request = ++latest;
      const timeout = window.setTimeout(() => probe.abort(), 8000);
      const query = new URLSearchParams();
      if (!tabOpened()) query.set("tab", "new");
      if (active) query.set("active", "1");
      active = false;
      try {
        const res = await fetch(`${SCOPE_CHECK_PATH}?${query}`, { cache: "no-store", signal: probe.signal });
        if (!res.ok) throw Error();
        const current = await res.json();
        if (request !== latest && !current.locked) return;
        if (current.locked) {
          lock();
          location.replace(`/unlock?${new URLSearchParams({ next: location.pathname + location.search })}`);
          return;
        }
        markTabOpened();
        if (current.viewKey !== viewKey) {
          lock();
          location.replace("/");
          return;
        }
        root.removeAttribute("data-tracker-locked");
        root.removeAttribute("data-tracker-offline");
        setReady(true);
      } catch {
        if (request === latest) {
          lock();
          root.setAttribute("data-tracker-offline", "");
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }
    const resume = () => { void check(true); };
    // The page stayed in view while another window was in front, so there is nothing to hide. Hiding it
    // here would also swallow the very click that brought the window back.
    const recheck = () => { void check(false); };
    // Only a page the browser kept from earlier can be out of date; a fresh load is checked below.
    const shown = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    const storage = (event: StorageEvent) => { if (event.key === "tracker-switch") resume(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", shown);
    window.addEventListener("pagehide", lock);
    window.addEventListener("focus", recheck);
    window.addEventListener("online", resume);
    window.addEventListener("storage", storage);
    const signs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
    signs.forEach((name) => document.addEventListener(name, touched, { passive: true }));
    // The server checked access and the PIN moments ago for a tab it has already let in. A new tab,
    // or a page reached with Back, stays covered until the answer comes.
    const visit = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    void check(!tabOpened() || visit?.type === "back_forward");
    const poll = window.setInterval(() => { if (!document.hidden) void check(false); }, 15000);
    return () => {
      latest++;
      controller?.abort();
      window.clearInterval(poll);
      signs.forEach((name) => document.removeEventListener(name, touched));
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", shown);
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("online", resume);
      window.removeEventListener("storage", storage);
      root.removeAttribute("data-tracker-locked");
      root.removeAttribute("data-tracker-offline");
    };
  }, [viewKey]);
  return <>
    <span hidden data-tracker-view={viewKey} />
    <div className="tracker-shield" role="status">
      <span>Checking tracker access…</span>
      <button className="tracker-retry underline" onClick={() => location.reload()}>Reconnect and retry</button>
    </div>
    <TrackerReady.Provider value={ready}>{children}</TrackerReady.Provider>
  </>;
}
