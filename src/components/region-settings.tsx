"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError } from "./form-error";
import { adoptTimezone, updateSettings } from "@/lib/actions";
import { allCurrencies, findCurrencyByCode } from "@/lib/currencies";
import { makeFormatters } from "@/lib/format";
import { REGIONS, regionOf, timezones } from "@/lib/regions";

const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } };
const noChange = () => () => undefined;
const field = "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm";

/** A tracker with no time zone takes this device's, once. It shows nothing. */
export function AdoptTimezone() {
  const router = useRouter();
  useEffect(() => {
    const zone = deviceZone();
    if (zone) void adoptTimezone(zone).then((r) => { if (r.ok) router.refresh(); }).catch(() => undefined);
  }, [router]);
  return null;
}

/** Where the tracker is used: country, currency and time zone. Each can be set on its own. */
export function RegionSettings({ currencyCode, country, timezone, canEdit }: { currencyCode: string; country: string | null; timezone: string | null; canEdit: boolean }) {
  const id = useId();
  const router = useRouter();
  const [f, setF] = useState({ country: country ?? "", currencyCode, timezone: timezone ?? "" });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // The server and the browser know slightly different lists and names, so the server draws only
  // the saved choices and the browser fills in the rest.
  const browser = useSyncExternalStore(noChange, () => true, () => false);
  const currencies = useMemo(() => (browser ? allCurrencies() : []), [browser]);
  // The saved zone is always offered, even when this device spells its list differently.
  const zones = useMemo(() => (browser ? [...new Set([...timezones(), ...(timezone ? [timezone] : [])])].sort() : []), [browser, timezone]);
  // Empty on the server, so the server and the browser draw the same thing first.
  const device = useSyncExternalStore(noChange, deviceZone, () => "");

  const region = regionOf(f.country);
  const currency = findCurrencyByCode(f.currencyCode);
  const sample = makeFormatters(currency?.symbol ?? "", region?.locale ?? currency?.locale ?? "en", f.currencyCode).money(1234567.89);
  const changed = f.country !== (country ?? "") || f.currencyCode !== currencyCode || f.timezone !== (timezone ?? "");
  // Choosing a country suggests its currency and time zone; both can still be changed before saving.
  const pick = (code: string) => {
    const next = regionOf(code);
    setF((s) => ({ country: code, currencyCode: next ? next.currency : s.currencyCode, timezone: next ? next.timezone : s.timezone }));
  };

  function save() {
    setError("");
    start(async () => {
      try {
        const res = await updateSettings({ currencyCode: f.currencyCode, country: f.country || null, timezone: f.timezone || null });
        if (res.ok) { toast.success("Region saved"); router.refresh(); } else setError(res.error || "Couldn't save. Try again.");
      } catch { setError("Couldn't save. Check your connection and try again."); }
    });
  }

  return (
    <section aria-labelledby={`${id}-title`} className="dashboard-panel flex flex-col justify-between space-y-5 p-4 sm:p-5">
      <div className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><Globe className="size-4" aria-hidden /></span>
          <div>
            <h2 id={`${id}-title`} className="text-base font-semibold">Country, currency and time zone</h2>
            <p className="text-xs text-muted-foreground">Where this tracker is used. It decides suggestions, how numbers are written, and what counts as today.</p>
          </div>
        </div>
        <label className="grid gap-1.5 text-xs font-medium">Country
          <select disabled={!canEdit} value={f.country} onChange={(e) => pick(e.target.value)} className={field}>
            <option value="">Not listed or not set</option>
            {browser ? REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>) : f.country && <option value={f.country}>{f.country}</option>}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium">Currency
          <select disabled={!canEdit} value={f.currencyCode} onChange={(e) => setF((s) => ({ ...s, currencyCode: e.target.value }))} className={field}>
            {browser ? currencies.map((c) => <option key={c.code} value={c.code}>{c.label} ({c.code}, {c.symbol})</option>) : <option value={f.currencyCode}>{f.currencyCode}</option>}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium">Time zone
          <select disabled={!canEdit} value={f.timezone} onChange={(e) => setF((s) => ({ ...s, timezone: e.target.value }))} className={field}>
            <option value="">Not set (uses UTC)</option>
            {browser ? zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>) : f.timezone && <option value={f.timezone}>{f.timezone.replaceAll("_", " ")}</option>}
          </select>
        </label>
        {canEdit && device && device !== f.timezone && (
          <Button type="button" size="sm" variant="outline" onClick={() => setF((s) => ({ ...s, timezone: device }))}>Use this device&apos;s time zone ({device.replaceAll("_", " ")})</Button>
        )}
        <p className="text-xs text-muted-foreground">
          {browser && <>Amounts will look like <span className="amount font-semibold text-foreground">{sample}</span>. </>}Changing the currency changes only the symbol; no amount is converted.
        </p>
      </div>
      <FormError>{error}</FormError>
      {canEdit && <Button onClick={save} disabled={pending || !changed} className="self-start">{pending ? "Saving…" : "Save region"}</Button>}
    </section>
  );
}
