import type { ReactNode } from "react";

/**
 * Clean, modern heading block above each auth form.
 */
export function AuthHeading({ title, sub }: { title: string; sub: ReactNode }) {
  return (
    <div className="mb-6 space-y-1">
      <h1 className="font-display text-[2rem] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[2.5rem]">
        {title}
      </h1>
      <div className="text-[0.9375rem] text-muted-foreground leading-relaxed">{sub}</div>
    </div>
  );
}
