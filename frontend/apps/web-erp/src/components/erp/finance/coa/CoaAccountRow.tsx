"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { Archive, BookOpen, Lock, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

interface CoaAccountRowProps {
  account: CoaAccountDto;
  canManage: boolean;
  branchNameById: ReadonlyMap<string, string>;
  onEdit: (account: CoaAccountDto) => void;
  onToggleStatus: (account: CoaAccountDto) => void;
  onDelete: (account: CoaAccountDto) => void;
}

/**
 * Single Chart of Accounts ledger row: monospace code on the left, account name
 * and quiet governance flags in the middle, and lock/action control on the right.
 */
export function CoaAccountRow({
  account,
  canManage,
  branchNameById,
  onEdit,
  onToggleStatus,
  onDelete,
}: CoaAccountRowProps) {
  const router = useRouter();
  const viewLedgerHref = `${JOURNAL_ROUTES.list}?coa=${encodeURIComponent(account.code)}`;
  const branchLabel = account.branch_id
    ? (branchNameById.get(account.branch_id) ?? "Branch-scoped")
    : null;

  const metadataLine = [
    account.is_system_account ? "System" : "Custom",
    branchLabel,
    account.is_interbranch_clearing ? "Inter-branch clearing" : null,
    !account.is_system_account && account.is_used ? "In use" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function buildRowActions(): ErpRowActionItem[] {
    const items: ErpRowActionItem[] = [
      {
        id: "view-ledger",
        label: "View Ledger",
        icon: BookOpen,
        onSelect: () => router.push(viewLedgerHref),
      },
      {
        id: "edit",
        label: account.is_used ? "Edit Name" : "Edit Account",
        icon: Pencil,
        onSelect: () => onEdit(account),
      },
      {
        id: "status",
        label: account.is_active ? "Archive" : "Reactivate",
        icon: account.is_active ? Archive : RotateCcw,
        tone: account.is_active ? "default" : "accent",
        onSelect: () => onToggleStatus(account),
      },
    ];

    if (!account.is_used) {
      items.push({
        id: "delete",
        label: "Delete",
        icon: Trash2,
        tone: "danger",
        onSelect: () => onDelete(account),
      });
    }

    return items;
  }

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(4.75rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors duration-150 sm:gap-x-4 sm:px-5 sm:py-3.5",
        account.is_active
          ? "hover:bg-surface-2/40"
          : "bg-surface-2/20 hover:bg-surface-2/45",
      )}
    >
      <span
        className={cn(
          "font-mono text-[12.5px] font-semibold tabular-nums",
          account.is_active ? "text-ink" : "text-muted",
        )}
      >
        {account.code}
      </span>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span
            className={cn(
              "truncate text-sm font-medium",
              account.is_active ? "text-ink" : "text-muted",
            )}
          >
            {account.name}
          </span>
          {!account.is_active ? (
            <ErpStatusBadge tone="neutral" mono={false}>
              Archived
            </ErpStatusBadge>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">{metadataLine}</p>
      </div>

      <div className="flex items-center justify-end gap-2.5">
        {account.is_system_account ? (
          <>
            <Link
              href={viewLedgerHref}
              title={`View ledger entries for ${account.code}`}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <BookOpen className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">View Ledger</span>
            </Link>
            <span
              title="System accounts are locked and cannot be edited, archived, or deleted."
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted"
            >
              <Lock className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Locked</span>
            </span>
          </>
        ) : canManage ? (
          <ErpRowActionMenu
            ariaLabel={`Actions for COA ${account.code}`}
            items={buildRowActions()}
          />
        ) : (
          <Link
            href={viewLedgerHref}
            title={`View ledger entries for ${account.code}`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <BookOpen className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">View Ledger</span>
          </Link>
        )}
      </div>
    </li>
  );
}
