import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChartNoAxesCombined,
  House,
  Landmark,
  CalendarDays,
  Settings,
  Download,
  Tags,
  Repeat,
  Target,
  Handshake,
  Users,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { Icon } from "./icon";
import { cn } from "@/lib/utils";
import { CardEmailsLink } from "./card-emails-link";
import { emailsWaiting } from "@/lib/gmail/waiting";
import type { AccountDTO } from "@/lib/queries";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { isPersonalLedger, trackerExportHref } from "@/lib/household-access";

const links = [
  { label: "Overview", href: "/", icon: House },
  { label: "Activity", href: "/?tab=transactions", icon: ArrowLeftRight },
  { label: "Accounts", href: "/?tab=accounts", icon: Landmark },
  { label: "Planning", href: "/?tab=planning", icon: CalendarDays },
  { label: "Insights", href: "/?tab=analytics", icon: ChartNoAxesCombined },
];
const manage = [
  { label: "Categories", href: "/?tab=categories", icon: Tags },
  { label: "Subscriptions & bills", href: "/?tab=recurring", icon: Repeat },
  { label: "Savings goals", href: "/?tab=goals", icon: Target },
  { label: "Shared expenses", href: "/?tab=split", icon: Handshake },
  { label: "Members & sharing", href: "/?tab=members", icon: Users },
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
  const [workspace, waiting] = await Promise.all([getActiveWorkspaceId(), emailsWaiting()]);
  return (
    <div className="app-shell min-h-dvh">
      <a
        href="#detail-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside className="nav-rail fixed inset-y-0 left-0 z-30 hidden flex-col px-3 py-4 lg:flex">
        <div className="mb-3 px-2.5">
          <Link href="/" className="group flex items-center gap-3" aria-label="Expense Tracker overview">
            <BrandMark className="size-8 shrink-0 text-brand" />
            <div className="nav-rail-name">
              <span className="block text-base font-semibold text-foreground group-hover:text-brand transition-colors">
                Expense Tracker
              </span>
              <span className="block text-[10px] font-medium text-muted-foreground">
                {workspace && isPersonalLedger(workspace) ? "Private ledger" : "Tracker"}
              </span>
            </div>
          </Link>
        </div>
        <div>
          <nav aria-label="Main navigation" className="space-y-1">
            {links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className={cn(
                  "nav-item",
                  (section === "Accounts"
                    ? link.label === "Accounts"
                    : link.label === "Activity") && "nav-item-active font-semibold",
                )}
              >
                <link.icon className="size-4" />
                <span className="nav-rail-name">{link.label}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-2.5 border-t border-border/60 pt-2.5">
          <nav aria-label="Manage" className="space-y-1">
            {waiting !== null && <CardEmailsLink waiting={waiting} />}
            {manage.map((link) => (
              <Link key={link.href} href={link.href} className="nav-item">
                <link.icon className="size-4" />
                <span className="nav-rail-name">{link.label}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-2.5 border-t border-border/60 pt-2.5">
          <nav aria-label="Your accounts" className="space-y-1">
            {accounts
              .filter((a) => !a.archived || a.id === accountId)
              .map((a) => (
                <Link
                  key={a.id}
                  href={`/accounts/${a.id}`}
                  aria-current={a.id === accountId ? "page" : undefined}
                  className={cn(
                    "nav-item",
                    a.id === accountId && "nav-item-active font-semibold",
                  )}
                >
                  <span className="shrink-0" style={{ color: a.color }}>
                    <Icon name={a.icon} size={20} />
                  </span>
                  <span className="nav-rail-name">{a.name}</span>
                </Link>
              ))}
          </nav>
        </div>
        <div className="mt-auto shrink-0 space-y-1 border-t border-border/60 pt-2.5">
          <Link href="/?tab=settings" className="nav-item group">
            <Settings className="size-[18px] text-muted-foreground group-hover:text-foreground transition-colors" />
            <span className="nav-rail-name">Settings</span>
          </Link>
          <a href={trackerExportHref(workspace)} className="nav-item group">
            <Download className="size-[18px] text-muted-foreground group-hover:text-foreground transition-colors" />
            <span className="nav-rail-name">Export data</span>
          </a>
        </div>
      </aside>
      <div className="rail-offset">
        <header className="pt-safe"><div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={
                section === "Accounts" ? "/?tab=accounts" : "/?tab=transactions"
              }
              aria-label={`Back to ${section === "Accounts" ? "accounts" : "activity"}`}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-card hover:bg-muted transition-colors"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <p className="truncate text-sm font-medium">
              <span className="text-muted-foreground">{section} / </span>
              <span className="text-foreground font-semibold">{title}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/?tab=settings"
              className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="size-4" />
            </Link>
            <ThemeToggle />
          </div>
        </div></header>
        <main
          id="detail-content"
          className="mobile-nav-content mx-auto max-w-[1320px] px-4 pt-2 pb-28 sm:px-6 sm:pt-4 lg:pb-10 xl:px-8"
        >
          {children}
        </main>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="mobile-tab-bar"
      >
        {links.map((link) => (
          <Link
            key={link.label}
            href={link.href}
            aria-current={link.label === (section === "Accounts" ? "Accounts" : "Activity") ? "page" : undefined}
            className="mobile-tab-item"
          >
            <link.icon aria-hidden="true" className="mobile-tab-icon" />
            <span>{link.label === "Overview" ? "Home" : link.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
