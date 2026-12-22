import { BrandMark } from "@/components/brand-mark";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

/** Sign-in pages: an ink sign on the left on wide screens, the form on the right. */
export function AuthShell({
  children,
  headline = "Pick up where your money book left off",
  sub = "Balances, budgets and shared entries, as you left them, on every device.",
}: {
  children: ReactNode;
  headline?: string;
  sub?: string;
}) {
  return (
    <div className="relative min-h-svh w-full overflow-x-clip bg-background text-foreground lg:grid lg:grid-cols-[1.1fr_1fr] xl:grid-cols-[1.2fr_1fr]">
      <aside className="relative isolate hidden min-h-svh flex-col justify-between overflow-hidden bg-brand-deep p-10 text-brand-deep-foreground lg:flex xl:p-14">
        <svg viewBox="0 0 400 400" className="absolute -right-24 -bottom-24 -z-10 size-[34rem] text-signal" aria-hidden><path d="M40 200h270M200 80l120 120-120 120" stroke="currentColor" strokeWidth="56" fill="none" /></svg>
        <Link href="/" className="inline-flex w-fit items-center gap-2.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand-deep-foreground" aria-label="Expense Tracker home">
          <BrandMark className="size-8" />
          <span className="text-lg font-semibold">Expense Tracker</span>
        </Link>
        <div className="max-w-lg pb-[24rem]">
          <h2 className="text-[clamp(2.2rem,3.4vw,3.2rem)] leading-[1.05] font-semibold text-balance">{headline}</h2>
          <p className="mt-5 text-lg leading-relaxed opacity-85">{sub}</p>
        </div>
      </aside>
      <div className="relative flex min-h-svh flex-col justify-between bg-background px-5 py-6 sm:px-10 lg:px-14 selection:bg-brand/20">
        {/* Top Header */}
        <header className="flex h-14 items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 lg:hidden focus-visible:outline-2 focus-visible:outline-brand rounded-xs"
            aria-label="Expense Tracker home"
          >
            <BrandMark className="size-7 text-brand" />
            <span className="text-base font-semibold">Expense Tracker</span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand rounded-xs"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to home</span>
            </Link>
            <div className="h-4 w-px bg-border" />
            <ThemeToggle />
          </div>
        </header>

        {/* Form Container */}
        <main className="my-auto flex w-full items-center justify-center py-8">
          <div className="w-full max-w-[380px]">
            {children}
          </div>
        </main>

        {/* Footer */}
        <footer className="py-4 text-center text-sm text-muted-foreground">
          <Link href="/help" className="underline-offset-4 hover:text-foreground hover:underline">Privacy and support</Link>
        </footer>
      </div>
    </div>
  );
}
