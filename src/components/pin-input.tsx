"use client";

import { Input } from "@/components/ui/input";

/** Four hidden digits. Opens the number pad on phones. */
export function PinInput({ value, onChange, ...props }: { value: string; onChange: (value: string) => void }
  & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type">) {
  return <Input {...props} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={value}
    onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))} />;
}
