"use client";

import { Delete } from "lucide-react";

// Keys look the same when tapped, so someone watching the screen can't read the PIN from them.
const key = "grid h-14 short-phone:h-12 place-items-center rounded-2xl text-2xl font-medium select-none [-webkit-tap-highlight-color:transparent] touch-manipulation focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50";

/** A number pad for touch screens. Computers type instead, so it only shows where a finger is the pointer. */
export function PinKeypad({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="Number pad" className="mx-auto hidden w-full max-w-80 grid-cols-3 gap-2 pointer-coarse:grid">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0"].map((n) => n
        ? <button key={n} type="button" disabled={disabled} onClick={() => onChange((value + n).slice(0, 4))} className={`${key} bg-card`}>{n}</button>
        : <span key="gap" />)}
      <button type="button" disabled={disabled || !value} onClick={() => onChange(value.slice(0, -1))} aria-label="Delete last number" className={key}>
        <Delete className="size-6" aria-hidden />
      </button>
    </div>
  );
}
