"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormError } from "./form-error";
import { PinInput } from "./pin-input";
import { lockNow, setPin, turnOffPin } from "@/lib/pin-actions";

/** Turn the PIN on, change it, turn it off, or lock this browser now. */
export function PinLock({ pin, onChange }: { pin: { on: boolean; recent: boolean }; onChange: () => void }) {
  const [mode, setMode] = useState<"" | "set" | "off">("");
  const [current, setCurrent] = useState("");
  const [first, setFirst] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const askCurrent = pin.on && !pin.recent;
  const close = () => { setMode(""); setCurrent(""); setFirst(""); setAgain(""); setError(""); };

  const submit = () => {
    if (mode === "set" && first !== again) return setError("The two PINs don't match.");
    setError("");
    start(async () => {
      const r = mode === "set" ? await setPin(first, current) : await turnOffPin(current);
      if (r.ok) {
        toast.success(mode === "off" ? "PIN lock is off" : pin.on ? "PIN changed" : "PIN lock is on");
        close(); onChange();
      } else if (r.signedOut) window.location.replace("/login?problem=pin");
      else setError(r.error);
    });
  };

  return (
    <div className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="text-sm font-semibold">PIN lock is {pin.on ? "on" : "off"}</h3>
          <p className="text-xs text-muted-foreground">
            {pin.on ? "This website asks" : "Turn it on and this website asks"} for your 4-digit PIN when you open it in a new tab, or after 15 minutes without using it. Five wrong tries sign you out.
          </p>
        </div>
        {!mode && (
          <div className="flex flex-wrap gap-2">
            {pin.on && <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await lockNow(); window.location.replace("/unlock"); })}>Lock now</Button>}
            {pin.on && <Button size="sm" variant="outline" onClick={() => setMode("off")}>Turn off</Button>}
            <Button size="sm" onClick={() => setMode("set")}>{pin.on ? "Change PIN" : "Set a PIN"}</Button>
          </div>
        )}
      </div>
      {mode && (
        <form className="flex flex-wrap items-end gap-x-6 gap-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {askCurrent && <Digits label="Current PIN" value={current} onChange={setCurrent} autoFocus />}
          {mode === "set" && <Digits label="New PIN" value={first} onChange={setFirst} autoFocus={!askCurrent} />}
          {mode === "set" && <Digits label="New PIN again" value={again} onChange={setAgain} />}
          <div className="flex min-h-11 items-center gap-2">
          <Button type="submit" size="sm" variant={mode === "off" ? "destructive" : "default"}
            disabled={pending || (askCurrent && current.length < 4) || (mode === "set" && (first.length < 4 || again.length < 4))}>
            {mode === "off" ? "Turn off PIN lock" : "Save PIN"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={close}>Cancel</Button>
          </div>
          <FormError>{error}</FormError>
        </form>
      )}
    </div>
  );
}

function Digits({ label, ...props }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return <label className="grid gap-1.5 text-xs font-medium">{label}<PinInput {...props} /></label>;
}
