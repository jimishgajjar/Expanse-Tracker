import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { MoneyStream } from "@/components/money-stream";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

/** Sign-in pages: the money stream on deep green beside the form, or above it as a sheet on phones. */
export function AuthShell({
  children,
  headline = "Pick up where your money book left off",
  sub = "Balances, budgets and shared entries, as you left them, on every device.",
  locked = false,
}: {
  children: ReactNode;
  headline?: string;
  sub?: string;
  locked?: boolean;
}) {
  return (
    <div className="flex min-h-svh w-full flex-col overflow-x-clip bg-brand-deep text-foreground lg:grid lg:grid-cols-[1.1fr_1fr] lg:bg-background lg:p-4">
      <aside className="relative isolate flex min-h-40 flex-1 flex-col justify-between overflow-hidden bg-brand-deep p-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-brand-deep-foreground sm:min-h-56 sm:px-8 lg:min-h-0 lg:rounded-[28px] lg:p-10 xl:p-12">
        <MoneyStream locked={locked} className="absolute inset-x-0 top-0 -z-10 h-full w-full lg:h-[68%]" />
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex min-h-11 w-fit items-center gap-2.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand-deep-foreground" aria-label="Expense Tracker home">
            <BrandMark className="size-8" />
            <span className={cn("font-display text-lg font-semibold", locked && "short-phone:hidden")}>Expense Tracker</span>
          </Link>
          <div className="lg:hidden [&_button]:size-11 [&_button]:text-brand-deep-foreground [&_button]:hover:bg-brand-deep-foreground/10"><ThemeToggle /></div>
        </div>
        <div className="hidden max-w-lg lg:block">
          <h2 className="font-display text-[clamp(2.2rem,3.4vw,3.2rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">{headline}</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-pretty opacity-85">{sub}</p>
        </div>
      </aside>

      <div className="relative -mt-7 flex flex-col rounded-t-[28px] bg-background px-5 pt-8 short-phone:pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-10 lg:mt-0 lg:rounded-none lg:py-4">
        <header className="hidden h-11 items-center justify-end gap-3 lg:flex">
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-xs text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand">
            <ArrowLeft className="size-4" aria-hidden />
            Back to home
          </Link>
          <ThemeToggle />
        </header>
        <main className="mx-auto flex w-full max-w-[400px] flex-1 items-center lg:py-8">{children}</main>
        <footer className="pt-6 text-center text-xs text-muted-foreground lg:pt-2">
          <Link href="/help" className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">Privacy and support</Link>
        </footer>
      </div>
    </div>
  );
}
