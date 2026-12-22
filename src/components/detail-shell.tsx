import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  CreditCard,
  Download,
  Handshake,
  House,
  Menu,
  Receipt,
  Repeat,
  Settings,
  Tags,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { Icon } from "./icon";
import { cn } from "@/lib/utils";
import type { AccountDTO } from "@/lib/queries";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { isPersonalLedger, trackerExportHref } from "@/lib/household-access";

const links = [
  { label: "Overview", href: "/", icon: House },
  { label: "Activity", href: "/?tab=transactions", icon: Receipt },
  { label: "Accounts", href: "/?tab=accounts", icon: Wallet },
  { label: "Credit cards", href: "/?tab=cards", icon: CreditCard },
  { label: "Planning", href: "/?tab=planning", icon: CalendarDays },
  { label: "Insights", href: "/?tab=analytics", icon: TrendingUp },
];
const manage = [
  { label: "Monthly review", href: "/?tab=review", icon: CalendarCheck },
  { label: "Categories", href: "/?tab=categories", icon: Tags },
  { label: "Subscriptions & bills", href: "/?tab=recurring", icon: Repeat },
  { label: "Savings goals", href: "/?tab=goals", icon: Target },
  { label: "Shared expenses", href: "/?tab=split", icon: Handshake },
  { label: "Members & sharing", href: "/?tab=members", icon: Users },
];
/** The phone bar matches the one on the main pages. */
const phone = [
  { label: "Home", href: "/", icon: House },
  { label: "Activity", href: "/?tab=transactions", icon: Receipt },
  { label: "Accounts", href: "/?tab=accounts", icon: Wallet },
  { label: "Insights", href: "/?tab=analytics", icon: TrendingUp },
  { label: "More", href: "/?tab=more", icon: Menu },
];

export async function DetailShell({
  children,
  accounts,
  accountId,
  section,
  title,
}: {
  children: ReactNode;
  accounts: AccountDTO[];
  accountId?: string;
  section: "Accounts" | "Categories" | "Tags";
  title: string;
}) {
  const workspace = await getActiveWorkspaceId();
  const here = section === "Accounts" ? "Accounts" : "Activity";
  return (
    <div className="app-shell min-h-dvh">
      <a
        href="#detail-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside className="sign-rail fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto px-3 py-5 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 rounded-md px-2">
          <BrandMark className="size-9" />
          <span className="text-lg font-bold leading-tight text-white">Expense Tracker</span>
        </Link>
        <nav aria-label="Main navigation" className="grid gap-1">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className={cn("nav-item", link.label === here && "nav-item-active")}
            >
              <link.icon className="size-5" />
              <span>{link.label}</span>
            </Link>
          ))}
        </nav>
        <details className="disclosure mt-1">
          <summary className="nav-item">More tools <ChevronDown className="size-4" aria-hidden /></summary>
          <nav aria-label="More tools" className="grid gap-1 pt-1">
            {manage.map((link) => (
              <Link key={link.href} href={link.href} className="nav-item">
                <link.icon className="size-5" />
                <span>{link.label}</span>
              </Link>
            ))}
          </nav>
        </details>
        <div className="mt-4 border-t border-sidebar-border pt-4">
          <p className="rail-label px-3 pb-1 text-sm">Your accounts</p>
          <nav aria-label="Your accounts" className="grid grid-cols-[minmax(0,1fr)] gap-1">
            {accounts
              .filter((a) => !a.archived || a.id === accountId)
              .map((a) => (
                <Link
                  key={a.id}
                  href={`/accounts/${a.id}`}
                  aria-current={a.id === accountId ? "page" : undefined}
                  className={cn("nav-item", a.id === accountId && "bg-sidebar-accent !font-bold !text-white")}
                >
                  <Icon name={a.icon} size={20} />
                  <span className="min-w-0 truncate" title={a.name}>{a.name}</span>
                </Link>
              ))}
          </nav>
        </div>
        <div className="mt-auto grid shrink-0 gap-1 pt-4">
          <Link href="/?tab=settings" className="nav-item">
            <Settings className="size-5" />
            <span>Settings</span>
          </Link>
          <a href={trackerExportHref(workspace)} className="nav-item">
            <Download className="size-5" />
            <span>Export data</span>
          </a>
        </div>
      </aside>
      <div className="min-w-0 lg:pl-60">
        <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6 pt-safe">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={
                section === "Accounts" ? "/?tab=accounts" : "/?tab=transactions"
              }
              aria-label={`Back to ${section === "Accounts" ? "accounts" : "activity"}`}
              className="grid size-10 shrink-0 place-items-center rounded-md border border-input hover:bg-muted transition-colors"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <p className="truncate text-base font-semibold">
              {title}<span className="sr-only"> in {section}{workspace && isPersonalLedger(workspace) ? ", private ledger" : ""}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/?tab=settings"
              className="grid size-10 place-items-center rounded-md border border-input text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="size-4" />
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main
          id="detail-content"
          className="mobile-nav-content mx-auto max-w-[1280px] px-4 pt-5 pb-28 sm:px-6 sm:pt-6 lg:px-8 lg:pb-8"
        >
          {children}
        </main>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="mobile-tab-bar"
      >
        {phone.map((link) => (
          <Link
            key={link.label}
            href={link.href}
            aria-current={link.label === here ? "page" : undefined}
            className="mobile-tab-item"
          >
            <link.icon aria-hidden="true" className="mobile-tab-icon" />
            <span>{link.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
