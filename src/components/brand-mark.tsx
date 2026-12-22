import { cn } from "@/lib/utils";

/**
 * The mark: a small yellow sign. An arrow for money moving, over the double rule a
 * bookkeeper draws under a final total. Same drawing as public/icon.svg.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden focusable="false">
      <rect width="32" height="32" rx="6" fill="#ffcb1f" />
      <path d="M7.5 12.5h16M17.5 6.5l6 6-6 6" stroke="#16202c" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" fill="none" />
      <path d="M6 22.5h20M6 26h20" stroke="#16202c" strokeWidth="1.75" fill="none" />
    </svg>
  );
}
