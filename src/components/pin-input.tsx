"use client";

import { cn } from "@/lib/utils";

const caretToEnd = (e: React.SyntheticEvent<HTMLInputElement>) => e.currentTarget.setSelectionRange(4, 4);

/** Four boxes that fill with dots. One real field lies over them, so the number pad, pasting and screen readers work as usual. */
export function PinInput({ value, onChange, size = "md", invalid, keypad, ...props }: { value: string; onChange: (value: string) => void; size?: "md" | "lg"; invalid?: boolean; /** The page has its own number pad, so the phone's stays away. */ keypad?: boolean }
  & Omit<React.ComponentProps<"input">, "value" | "onChange" | "type" | "size" | "className">) {
  return (
    <span className={cn("group relative inline-flex", size === "lg" ? "gap-3 sm:gap-4" : "gap-2", invalid && "pin-shake")}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} aria-hidden data-next={i === Math.min(value.length, 3) || undefined} data-keypad={keypad || undefined}
          className={cn("grid place-items-center border border-input bg-card transition-[border-color,box-shadow] dark:bg-input/30",
            size === "lg" ? "size-16 rounded-2xl" : "size-11 rounded-lg",
            i < value.length && "border-foreground/50",
            invalid && "border-destructive",
            "data-keypad:data-next:border-ring data-keypad:data-next:ring-3 data-keypad:data-next:ring-ring/50 group-focus-within:data-next:border-ring group-focus-within:data-next:ring-3 group-focus-within:data-next:ring-ring/50")}>
          {i < value.length && <span className={cn("pin-dot rounded-full bg-foreground", size === "lg" ? "size-3.5" : "size-2.5")} />}
        </span>
      ))}
      <input {...props} type="password" inputMode={keypad ? "none" : "numeric"} autoComplete="off" maxLength={4} value={value} aria-invalid={invalid || undefined}
        onFocus={caretToEnd} onClick={caretToEnd}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className="absolute inset-0 size-full cursor-text text-base opacity-0" />
    </span>
  );
}
