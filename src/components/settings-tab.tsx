"use client";

import Link from "next/link";
import {
  Bell,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImportForm } from "@/components/import-form";
import { ChangePasswordForm } from "@/components/change-password-form";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { HouseholdNotifications } from "./household-notifications";
import { RegionSettings } from "./region-settings";
import { BackupStatus } from "./backup-status";
import { SecurityPanel } from "./security-panel";
import { DensityControl } from "./display-density";
import { PilotTimingControls } from "./pilot-timings";
import { logout } from "@/lib/auth";
import { useExportHref } from "./settings-provider";

interface SettingsTabProps {
  currencyCode: string;
  country: string | null;
  timezone: string | null;
  userEmail: string;
  workspaceName: string;
  canEdit?: boolean;
  pilot?: boolean;
}

export function SettingsTab({
  currencyCode,
  country,
  timezone,
  userEmail,
  workspaceName,
  canEdit = true,
  pilot = false,
}: SettingsTabProps) {
  const exportHref = useExportHref();

  return (
    <div className="space-y-6">
      <section className="dashboard-panel space-y-3 p-4"><h2 className="font-semibold">Household tools</h2>
        <nav aria-label="Setup and support" className="flex flex-wrap gap-x-5 text-sm text-brand underline">
          {pilot && <Link className="py-3" href="/setup">Resume household setup</Link>}
          {pilot && <Link className="py-3" href="/feedback">Report a problem</Link>}
          <Link className="py-3" href="/help">Privacy, limitations &amp; account closure</Link>
          <Link className="py-3" href="/exports">Download activity in parts</Link>
        </nav><DensityControl />{pilot && <PilotTimingControls/>}</section>
      <BackupStatus />
      {/* Grid of Settings Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <RegionSettings key={`${currencyCode}:${country}:${timezone}`} currencyCode={currencyCode} country={country} timezone={timezone} canEdit={canEdit} />

        {/* CARD 2: ACTIVE WORKSPACE & NOTIFICATIONS */}
        <div className="space-y-6">
          <div className="dashboard-panel p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand">
                <Wallet className="size-4" />
              </span>
              <h2 className="text-base font-semibold text-foreground">
                Active Workspace
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <span className="text-muted-foreground text-[11px] font-medium">Workspace</span>
                <p className="mt-1 font-semibold text-foreground truncate">
                  {workspaceName}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <span className="text-muted-foreground text-[11px] font-medium">Your Role</span>
                <p className="mt-1 font-semibold text-positive capitalize">
                  {canEdit ? "Editor / Manager" : "Viewer"}
                </p>
              </div>
            </div>
          </div>

          <div className="dashboard-panel p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand">
                <Bell className="size-4" />
              </span>
              <h2 className="text-base font-semibold text-foreground">
                Reminders and digests
              </h2>
            </div>
            <HouseholdNotifications />
          </div>
        </div>

        {/* CARD 3: DATA PORTABILITY & BACKUP */}
        <div className="dashboard-panel p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand">
              <Database className="size-4" />
            </span>
            <h2 className="text-base font-semibold text-foreground">
              Data & Backups
            </h2>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-semibold text-foreground">
                <FileSpreadsheet className="size-4 text-brand" /> Full Ledger (.xlsx)
              </span>
              <span className="rounded bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">
                Excel
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Export this workspace’s ledger, transfers, bills, goals, tags, and edit history. For complete recovery, use verified encrypted backups.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl border-border/80 font-semibold shadow-xs hover:bg-muted/60"
              onClick={() => window.location.assign(exportHref)}
            >
              <Download className="mr-1.5 size-4 text-brand" /> Download export (.xlsx)
            </Button>
          </div>

          {canEdit && (
            <div className="space-y-2 pt-2 border-t border-border/60">
              <span className="text-xs font-semibold text-foreground">
                Import Transactions (CSV or Excel)
              </span>
              <p className="text-[11px] text-muted-foreground">
                Bring income and expenses into your tracker from a transaction file.
              </p>
              <ImportForm />
            </div>
          )}
        </div>

        {/* CARD 4: ACCOUNT CREDENTIALS & SECURITY */}
        <div className="dashboard-panel p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand">
              <ShieldCheck className="size-4" />
            </span>
            <h2 className="text-base font-semibold text-foreground">
              Your account
            </h2>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/10 font-bold text-brand">
                <User className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{userEmail}</p>
                <p className="text-[11px] text-muted-foreground">Signed in on this device</p>
              </div>
            </div>
            <form action={logout}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="rounded-xl border-border/80 text-xs font-semibold hover:bg-negative/10 hover:text-negative shadow-xs"
              >
                <LogOut className="mr-1 size-3.5" /> Sign out
              </Button>
            </form>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <KeyRound className="size-3.5 text-brand" />
              <span>Change password</span>
            </div>
            <ChangePasswordForm />
          </div>

          {/* Danger Zone */}
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-destructive font-semibold text-xs">
              <ShieldAlert className="size-3.5" />
              <span>Close your account</span>
            </div>
            <DeleteAccountForm />
          </div>
        </div>
      </div>
      <SecurityPanel />
    </div>
  );
}
