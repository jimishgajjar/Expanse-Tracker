"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  ChevronDown,
  Minus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreActions } from "./more-actions";
import { DropdownMenuItem, DropdownMenuSeparator } from "./ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { AccountDialog } from "@/components/account-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TransactionDialog } from "@/components/transaction-dialog";
import { deleteAccount, setAccountArchived } from "@/lib/actions";
import { useFormat } from "@/components/settings-provider";
import { cn } from "@/lib/utils";
import type { AccountDTO, CategoryDTO } from "@/lib/queries";

export function AccountsSection({
  accounts,
  categories,
  canEdit = true,
  showTotal = true,
}: {
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  canEdit?: boolean;
  showTotal?: boolean;
}) {
  const router = useRouter();
  const headingId = useId();
  const { balanceMoney } = useFormat();
  const [showArchived, setShowArchived] = useState(false);

  const total = accounts.reduce((s, a) => s + a.balance, 0);
  // Credit cards are shown and managed in Credit cards only. They still count in the total.
  const cards = accounts.filter((a) => a.type === "card");
  const active = accounts.filter((a) => a.type !== "card" && !a.archived);
  const archived = accounts.filter((a) => a.type !== "card" && a.archived);
  const archivedTotal = archived.reduce((s, a) => s + a.balance, 0);

  async function remove(id: string) {
    const res = await deleteAccount(id);
    if (res.ok) {
      toast.success("Account deleted");
      router.refresh();
    } else toast.error(res.error);
  }
  async function setArchived(id: string, value: boolean) {
    const res = await setAccountArchived(id, value);
    if (res.ok) {
      toast.success(value ? "Account archived" : "Account restored");
      router.refresh();
    } else toast.error(res.error);
  }

  const shared = {
    accounts,
    categories,
    canEdit,
    balanceMoney,
    onRemove: remove,
    onArchive: setArchived,
    inlineActions: showTotal,
  };

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id={headingId} className="text-xl font-bold">
              Your accounts
            </h2>
          </div>
          {showTotal && <p className="text-base text-muted-foreground">
            Total across accounts:{" "}
            <span className="amount font-bold text-foreground">
              {balanceMoney(total)}
            </span>
          </p>}
        </div>
        {canEdit && (
          <AccountDialog
            trigger={
              <Button variant="outline" className="gap-1.5">
                <Plus /> Add account
              </Button>
            }
          />
        )}
      </div>

      <div className="dashboard-panel sign-rows">
        {active.map((a) => (
          <AccountCard key={a.id} account={a} {...shared} />
        ))}
        {active.length === 0 && archived.length === 0 && (
          <p className="px-4 py-8 text-center text-base text-muted-foreground">
            No accounts yet, add one to get started.
          </p>
        )}
      </div>

      {showTotal && cards.length > 0 && (
        <p className="text-sm text-muted-foreground">
          The total includes {balanceMoney(cards.reduce((s, a) => s + a.balance, 0))} on {cards.length} credit {cards.length === 1 ? "card" : "cards"}. <Link href="/?tab=cards" className="text-link">Manage your credit cards</Link>
        </p>
      )}

      {archived.length > 0 && (
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="flex min-h-10 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                showArchived ? "" : "-rotate-90",
              )}
            />
            Archived accounts ({archived.length})
            <span className="amount">
              · {balanceMoney(archivedTotal)}
            </span>
          </button>
          {showArchived && (
            <div className="dashboard-panel sign-rows">
              {archived.map((a) => (
                <AccountCard key={a.id} account={a} {...shared} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function AccountCard({
  account: a,
  accounts,
  categories,
  canEdit,
  balanceMoney,
  onRemove,
  onArchive,
  inlineActions,
}: {
  account: AccountDTO;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  canEdit: boolean;
  balanceMoney: (n: number) => string;
  onRemove: (id: string) => void;
  onArchive: (id: string, value: boolean) => void;
  /** Accounts shows its actions as buttons; Overview keeps them in the row's menu. */
  inlineActions: boolean;
}) {
  const kinds = [
    { type: "income", icon: Plus, label: "Add income", aria: `Add income to ${a.name}` },
    { type: "expense", icon: Minus, label: "Add expense", aria: `Add expense to ${a.name}` },
    { type: "transfer", icon: ArrowRightLeft, label: "Transfer", aria: `Transfer from ${a.name}` },
  ] as const;
  const add = (inMenu: boolean) => kinds.map(({ type, icon: KindIcon, label, aria }) => (
    <TransactionDialog
      key={type}
      accounts={accounts}
      categories={categories}
      defaultAccountId={a.id}
      defaultType={type}
      trigger={inMenu
        ? <DropdownMenuItem closeOnClick={false} nativeButton render={<button type="button" />}><KindIcon />{label}</DropdownMenuItem>
        : <Button variant="outline" size="sm" aria-label={aria} className="flex-1 lg:flex-none"><KindIcon className="hidden min-[420px]:block" />{label}</Button>}
    />
  ));
  const kind = [a.type.toLowerCase() !== a.name.trim().toLowerCase() && a.type, a.archived && "Archived"].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 transition-colors hover:bg-hover sm:px-5">
      <Link
        href={`/accounts/${a.id}`}
        aria-label={`Open ${a.name}, balance ${balanceMoney(a.balance)}`}
        className="group flex min-h-12 min-w-0 flex-1 basis-48 items-center gap-3 rounded-md"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-md" style={{ backgroundColor: `${a.color}1f`, color: a.color }}>
          <Icon name={a.icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold [overflow-wrap:anywhere] group-hover:underline">{a.name}</span>
          {kind && <span className="block text-sm text-muted-foreground first-letter:uppercase">{kind}</span>}
        </span>
        <span className={cn("amount shrink-0 text-xl font-bold", a.balance < 0 && "text-negative")}>{balanceMoney(a.balance)}</span>
      </Link>
      {canEdit && inlineActions && !a.archived && <div className="order-last flex w-full gap-2 lg:order-none lg:w-auto">{add(false)}</div>}
      {canEdit && (
        <MoreActions label={`More actions for ${a.name}`}>
          {a.archived ? (
            <DropdownMenuItem onClick={() => onArchive(a.id, false)}>
              <ArchiveRestore />
              Restore account
            </DropdownMenuItem>
          ) : (
            <>
              {!inlineActions && <>{add(true)}<DropdownMenuSeparator /></>}
              <AccountDialog
                account={a}
                trigger={
                  <DropdownMenuItem closeOnClick={false} nativeButton render={<button type="button" />}>
                    <Pencil />
                    Edit account
                  </DropdownMenuItem>
                }
              />
              <DropdownMenuItem onClick={() => onArchive(a.id, true)}>
                <Archive />
                Archive account
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <ConfirmDialog
            trigger={
              <DropdownMenuItem variant="destructive" closeOnClick={false} nativeButton render={<button type="button" />}>
                <Trash2 />
                Delete account
              </DropdownMenuItem>
            }
            title={`Delete "${a.name}"?`}
            description="Its transactions and transfers will be deleted too. This can't be undone. Archive instead to keep the history."
            onConfirm={() => onRemove(a.id)}
          />
        </MoreActions>
      )}
    </div>
  );
}
