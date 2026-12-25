"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const HALF_HOUR = 30 * 60_000;

/** Looks for new bank emails when the tracker is opened or returned to, and shows them only if there are any. */
export function EmailCheck({ scope }: { scope: string }) {
  const router = useRouter();
  useEffect(() => {
    const key = `gmail-checked:${scope}`;
    let gone = false;
    async function look() {
      if (document.visibilityState !== "visible") return;
      try {
        // Shared by every tab of this browser. The server keeps its own limit too.
        if (Date.now() - Number(localStorage.getItem(key) ?? 0) < HALF_HOUR) return;
        localStorage.setItem(key, String(Date.now()));
      } catch { /* Private windows may refuse storage; the server limit still applies. */ }
      const r = await fetch("/api/gmail/check", { method: "POST" }).then((x) => (x.ok ? x.json() : null)).catch(() => null) as { found: number } | null;
      if (!gone && r && r.found > 0) router.refresh();
    }
    void look();
    document.addEventListener("visibilitychange", look);
    return () => { gone = true; document.removeEventListener("visibilitychange", look); };
  }, [router, scope]);
  return null;
}
