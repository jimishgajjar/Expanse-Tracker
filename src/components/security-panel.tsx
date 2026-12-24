"use client";

import { useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { encode } from "uqr";
import { KeyRound, LaptopMinimal, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormError } from "./form-error";
import { PinLock } from "./pin-lock";
import { finishTwoStep, securityOverview, signOutDevice, startTwoStep, stopTwoStep } from "@/lib/security-actions";
import type { DeviceSession } from "@/lib/devices";

type Overview = { mfa: { enabled: boolean; recoveryLeft: number; available: boolean }; pin: { on: boolean; recent: boolean }; sessions: DeviceSession[] };

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 2) return "Active now";
  if (mins < 60) return `Active ${mins} minutes ago`;
  if (mins < 48 * 60) return `Active ${Math.round(mins / 60)} hours ago`;
  return `Active ${Math.round(mins / 1440)} days ago`;
};

/** Two-step sign-in and the list of signed-in devices. */
export function SecurityPanel() {
  const recoveryUsed = useSearchParams().get("recovery") === "used";
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const load = () => securityOverview().then((r) => (r.ok ? setData({ mfa: r.mfa, pin: r.pin, sessions: r.sessions }) : setError(r.error)))
    .catch(() => setError("Couldn't load your sign-in security. Check your connection and reload the page."));
  useEffect(() => { void load(); }, []);

  return (
    <section aria-labelledby="security-title" className="dashboard-panel overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3 sm:px-5">
        <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand"><ShieldCheck className="size-4" aria-hidden /></span>
        <div>
          <h2 id="security-title" className="text-base font-semibold">Sign-in security</h2>
          <p className="text-xs text-muted-foreground">Your PIN, two-step sign-in, and every device that is signed in to your account.</p>
        </div>
      </div>
      {recoveryUsed && (
        <p className="border-b border-border bg-negative/5 px-4 py-3 text-sm sm:px-5">
          You signed in with a recovery code, so it can&apos;t be used again.{data?.mfa.enabled ? ` ${data.mfa.recoveryLeft} left.` : ""} If you lost your phone, turn two-step sign-in off and on again to get a new set.
        </p>
      )}
      {!data ? (
        <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">{error || "Loading…"}</p>
      ) : (
        <div className="divide-y divide-border">
          <PinLock pin={data.pin} onChange={load} />
          <TwoStep mfa={data.mfa} onChange={load} />
          <div className="px-4 py-4 sm:px-5">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Signed-in devices</h3>
              {data.sessions.length > 1 && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => {
                  const r = await signOutDevice("others");
                  if (r.ok) { toast.success(`Signed out ${r.ended} other ${r.ended === 1 ? "device" : "devices"}`); await load(); } else toast.error(r.error);
                })}>Sign out all other devices</Button>
              )}
            </div>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {data.sessions.filter((s) => s.recorded || s.current).map((s) => (
                <li key={s.handle} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                    {/iPhone|Android|iPad|app/.test(s.label) ? <Smartphone className="size-4" /> : <LaptopMinimal className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s.label}{s.current && <span className="ml-1.5 text-xs font-normal text-brand">This device</span>}</span>
                    <span className="block text-xs text-muted-foreground">{ago(s.lastActive)}</span>
                  </span>
                  {!s.current && (
                    <Button size="sm" variant="ghost" disabled={pending} className="text-negative hover:bg-negative/10" onClick={() => start(async () => {
                      const r = await signOutDevice(s.handle);
                      if (r.ok) { toast.success("Signed out"); await load(); } else toast.error(r.error);
                    })}>Sign out</Button>
                  )}
                </li>
              ))}
              {(() => {
                const older = data.sessions.filter((s) => !s.recorded && !s.current);
                if (!older.length) return null;
                return (
                  <li className="flex items-center gap-3 px-3 py-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden><LaptopMinimal className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{older.length} older {older.length === 1 ? "sign-in" : "sign-ins"}</span>
                      <span className="block text-xs text-muted-foreground">From before devices were recorded. Sign them out if you don&apos;t recognise them all.</span>
                    </span>
                    <Button size="sm" variant="ghost" disabled={pending} className="text-negative hover:bg-negative/10" onClick={() => start(async () => {
                      const r = await signOutDevice("unrecorded");
                      if (r.ok) { toast.success(`Signed out ${r.ended} older ${r.ended === 1 ? "sign-in" : "sign-ins"}`); await load(); } else toast.error(r.error);
                    })}>Sign out all</Button>
                  </li>
                );
              })()}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">You get an email whenever a device signs in for the first time.</p>
          </div>
        </div>
      )}
    </section>
  );
}

/** Drawn in the browser, so the secret inside never goes to another service. Always dark on white: scanners need it. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 4 });
  const dots = data.flatMap((line, y) => line.flatMap((on, x) => on ? [`M${x} ${y}h1v1h-1z`] : [])).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Setup code to scan with your authenticator app" shapeRendering="crispEdges" className="my-2 block size-48 rounded-lg border border-border bg-white">
      <path d={dots} fill="#000" />
    </svg>
  );
}

function TwoStep({ mfa, onChange }: { mfa: Overview["mfa"]; onChange: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [password, setPassword] = useState("");
  const [turningOff, setTurningOff] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (codes) {
    return (
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <h3 className="text-sm font-semibold">Save your recovery codes</h3>
        <p className="text-sm text-muted-foreground">If you lose your phone, each of these signs you in once. Save them somewhere safe, like your password manager. They won&apos;t be shown again.</p>
        <ul className="grid grid-cols-2 [font-family:ui-monospace,Consolas,monospace] gap-2 rounded-xl border border-border bg-muted/40 p-3 text-sm sm:grid-cols-4">
          {codes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(codes.join("\n")).then(() => toast.success("Copied"))}>Copy codes</Button>
          <Button size="sm" onClick={() => { setCodes(null); onChange(); }}>I&apos;ve saved them</Button>
        </div>
      </div>
    );
  }

  if (mfa.enabled) {
    return (
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><KeyRound className="size-4 text-positive" aria-hidden /> Two-step sign-in is on</h3>
            <p className="text-xs text-muted-foreground">Signing in needs your password and a code from your authenticator app. {mfa.recoveryLeft} recovery {mfa.recoveryLeft === 1 ? "code" : "codes"} left.</p>
          </div>
          {!turningOff && <Button size="sm" variant="outline" onClick={() => setTurningOff(true)}>Turn off</Button>}
        </div>
        {turningOff && (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setError(""); start(async () => {
            const r = await stopTwoStep(password);
            if (r.ok) { toast.success("Two-step sign-in is off"); setTurningOff(false); setPassword(""); onChange(); } else setError(r.error);
          }); }}>
            <label className="grid min-w-48 flex-1 gap-1 text-xs font-medium">Your password
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <Button type="submit" size="sm" variant="destructive" disabled={pending || !password}>Turn off two-step sign-in</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setTurningOff(false)}>Cancel</Button>
            <FormError>{error}</FormError>
          </form>
        )}
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="max-w-xl">
          <h3 className="text-sm font-semibold">Two-step sign-in is off</h3>
          <p className="text-xs text-muted-foreground">Turn it on and signing in also needs a 6-digit code from an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password. Anyone who learns your password still can&apos;t get in.</p>
          {!mfa.available && <p className="mt-1 text-xs text-negative">The server needs MFA_ENCRYPTION_KEY set before this can be turned on.</p>}
        </div>
        <Button size="sm" disabled={pending || !mfa.available} onClick={() => start(async () => {
          const r = await startTwoStep();
          if (r.ok) setSetup({ secret: r.secret, uri: r.uri }); else toast.error(r.error);
        })}>Turn on two-step sign-in</Button>
      </div>
    );
  }

  return (
    <form className="space-y-3 px-4 py-4 sm:px-5" onSubmit={(e) => { e.preventDefault(); setError(""); start(async () => {
      const r = await finishTwoStep(code);
      if (r.ok) { setCodes(r.recoveryCodes); setSetup(null); setCode(""); toast.success("Two-step sign-in is on"); } else setError(r.error);
    }); }}>
      <h3 className="text-sm font-semibold">Set up your authenticator app</h3>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
        <li>
          <span className="pointer-coarse:hidden">In your authenticator app, choose to add an account and scan this square:</span>
          <span className="hidden pointer-coarse:inline"><a href={setup.uri} className="text-link">Open your authenticator app</a> to add Expense Tracker. Setting up another phone? Scan this square with it:</span>
          <QrCode text={setup.uri} />
          Can&apos;t scan it? Choose &ldquo;Enter a setup key&rdquo; in the app and type this key:
          <code className="mt-1.5 block break-words [font-family:ui-monospace,Consolas,monospace] rounded-lg bg-muted px-3 py-2 text-sm tracking-wider text-foreground">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
        </li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium">6-digit code
          <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="w-36 text-center tracking-[0.25em]" />
        </label>
        <Button type="submit" size="sm" disabled={pending || code.replace(/\s/g, "").length < 6}>Turn on</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setSetup(null)}>Cancel</Button>
      </div>
      <FormError>{error}</FormError>
    </form>
  );
}
