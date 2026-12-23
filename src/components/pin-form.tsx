"use client";

import { useState, useTransition } from "react";
import { signOutForPin, unlockWithPin } from "@/lib/pin-actions";
import { markTabOpened } from "@/lib/tab-opened";
import { AuthHeading } from "@/components/auth-heading";
import { FormError } from "@/components/form-error";
import { PinInput } from "@/components/pin-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function PinForm({ email, next }: { email: string; next: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [opening, setOpening] = useState(false);

  const submit = (value: string) => {
    if (pending || opening || value.length < 4) return;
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
    <div className="w-full space-y-6">
      <AuthHeading title="Enter your PIN" sub={`You're signed in as ${email}.`} />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(pin); }}>
        <div className="space-y-1.5">
          <Label htmlFor="pin" className="text-xs font-semibold">4-digit PIN</Label>
          <PinInput id="pin" value={pin} autoFocus onChange={(v) => { setPin(v); if (v.length === 4) submit(v); }}
            className="h-14 rounded-xl text-center text-2xl tracking-[0.6em]" />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending || opening || pin.length < 4} className="h-11 w-full rounded-xl font-semibold">
          {pending || opening ? "Opening…" : "Open"}
        </Button>
      </form>
      <form action={signOutForPin}>
        <button className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Forgot your PIN? Sign in again
        </button>
      </form>
    </div>
  );
}
