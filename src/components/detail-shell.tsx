import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  CreditCard,
  House,
  Receipt,
  TrendingUp,
  Wallet,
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
import { SideMenu, SideMenuGroup } from "./side-menu";
import { emailsWaiting } from "@/lib/gmail/waiting";
import type { AccountDTO } from "@/lib/queries";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { isPersonalLedger, trackerExportHref } from "@/lib/household-access";

// Same names, icons and order as the menu on the main pages.
const menu = [
  { label: "Overview", href: "/", icon: House },
  { label: "Activity", href: "/?tab=transactions", icon: Receipt },
  { label: "Accounts", href: "/?tab=accounts", icon: Wallet },
  { label: "Credit cards", href: "/?tab=cards", icon: CreditCard },
  { label: "Planning", href: "/?tab=planning", icon: CalendarDays },
  { label: "Monthly review", href: "/?tab=review", icon: CalendarCheck },
  { label: "Insights", href: "/?tab=analytics", icon: TrendingUp },
];
/** The phone bar has room for five. */
const links = menu.filter((l) => l.label !== "Credit cards" && l.label !== "Monthly review");
const manage = [
  { label: "Categories", href: "/?tab=categories", icon: Tags, edit: true },
  { label: "Subscriptions & bills", href: "/?tab=recurring", icon: Repeat, edit: true },
  { label: "Savings goals", href: "/?tab=goals", icon: Target, edit: true },
  { label: "Shared expenses", href: "/?tab=split", icon: Handshake, edit: false },
  { label: "Members & sharing", href: "/?tab=members", icon: Users, edit: false },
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
      <SideMenu
        subtitle={workspace && isPersonalLedger(workspace) ? "Private ledger" : "Tracker"}
        footer={<>
          <Link href="/?tab=settings" className="nav-item">
            <Settings />
            <span className="nav-rail-name">Settings</span>
          </Link>
          <a href={trackerExportHref(workspace)} className="nav-item">
            <Download />
            <span className="nav-rail-name">Export data</span>
          </a>
        </>}
      >
        <nav aria-label="Main navigation" className="grid gap-1">
          {menu.map((link) => {
            const current = link.label === (section === "Accounts" ? "Accounts" : "Activity");
            return (
              <Fragment key={link.label}>
                <Link href={link.href} className={cn("nav-item", current && "nav-item-active")}>
                  <link.icon />
                  <span className="nav-rail-name">{link.label}</span>
                </Link>
                {link.label === "Credit cards" && waiting !== null && <CardEmailsLink waiting={waiting} />}
              </Fragment>
            );
          })}
        </nav>
        <SideMenuGroup id="accounts" name="Your accounts">
          {accounts
            .filter((a) => !a.archived || a.id === accountId)
            .map((a) => (
              <Link
                key={a.id}
                href={`/accounts/${a.id}`}
                aria-current={a.id === accountId ? "page" : undefined}
                className={cn("nav-item", a.id === accountId && "nav-item-active")}
              >
                <span className="grid size-5 shrink-0 place-items-center" style={{ color: a.color }}>
                  <Icon name={a.icon} size={20} />
                </span>
                <span className="nav-rail-name">{a.name}</span>
              </Link>
            ))}
        </SideMenuGroup>
        <SideMenuGroup id="manage" name="Manage">
          {manage.filter((link) => waiting !== null || !link.edit).map((link) => (
            <Link key={link.href} href={link.href} className="nav-item">
              <link.icon />
              <span className="nav-rail-name">{link.label}</span>
            </Link>
          ))}
        </SideMenuGroup>
      </SideMenu>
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
