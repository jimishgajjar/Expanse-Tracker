"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { signOutForPin, unlockWithPin } from "@/lib/pin-actions";
import { markTabOpened } from "@/lib/tab-opened";
import { AuthHeading } from "@/components/auth-heading";
import { PinInput } from "@/components/pin-input";
import { PinKeypad } from "@/components/pin-keypad";
import { Label } from "@/components/ui/label";

const TOUCH = "(pointer: coarse)";
const watchTouch = (changed: () => void) => { const q = matchMedia(TOUCH); q.addEventListener("change", changed); return () => q.removeEventListener("change", changed); };

export function PinForm({ email, next }: { email: string; next: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [opening, setOpening] = useState(false);

  const touch = useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);
  const field = useRef<HTMLInputElement>(null);
  // Not on touch screens: focusing there would bring up the phone's own keyboard over ours.
  useEffect(() => { if (!matchMedia(TOUCH).matches) field.current?.focus(); }, []);
  const busy = pending || opening;
  const change = (value: string) => { setPin(value); setError(""); if (value.length === 4) submit(value); };

  const submit = (value: string) => {
    if (busy || value.length < 4) return;
    setError("");
    start(async () => {
      const r = await unlockWithPin(value).catch(() => ({ ok: false as const, error: "Couldn't check your PIN. Check your connection and try again.", signedOut: false }));
      if (r.ok) {
        markTabOpened();
        setOpening(true);
        window.location.replace(next);
      } else if (r.signedOut) {
        window.location.replace(`/login?${new URLSearchParams({ problem: "pin", next })}`);
      } else {
        setPin("");
        setError(r.error);
      }
    });
  };

  return (
    <div className="w-full space-y-6 text-center short-phone:space-y-3">
      <AuthHeading title="Enter your PIN" sub={<span className="break-words">{email}</span>} />
      <form className="grid justify-items-center gap-3" onSubmit={(e) => { e.preventDefault(); submit(pin); }}>
        <Label htmlFor="pin" className="sr-only">4-digit PIN</Label>
        <PinInput id="pin" ref={field} size="lg" value={pin} keypad={touch} invalid={!!error} readOnly={busy} onChange={change} />
        {/* Always a line high, so the number pad stays put when a message appears. */}
        <div className="min-h-5 text-sm">
          {error ? <p role="alert" className="font-medium text-negative">{error}</p> : <p role="status" className="text-muted-foreground">{busy && "Opening…"}</p>}
        </div>
      </form>
      <PinKeypad value={pin} onChange={change} disabled={busy} />
      <form action={signOutForPin}>
        <button className="min-h-11 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Forgot your PIN? Sign in again
        </button>
      </form>
    </div>
  );
}
