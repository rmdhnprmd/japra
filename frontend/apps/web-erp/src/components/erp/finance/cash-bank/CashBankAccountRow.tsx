"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { Archive, BookOpen, Landmark, Pencil, RotateCcw, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { maskAccountNumber } from "@/components/erp/finance/cash-bank/cashBankUtils";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface CashBankAccountRowProps {
  account: CashBankAccountDto;
  canMutate?: boolean;
  onEdit?: (account: CashBankAccountDto) => void;
  onToggleStatus?: (account: CashBankAccountDto) => void;
}

/**
 * One account in the ledger: identity on the left, reconciliation recency in the
 * middle, balance & actions anchored right in tabular figures.
 */
export function CashBankAccountRow({
  account,
  canMutate = false,
  onEdit,
  onToggleStatus,
}: CashBankAccountRowProps) {
  const router = useRouter();
  const Icon = account.account_type === "BANK" ? Landmark : Wallet;
  const identity = [
    account.bank_name,
    maskAccountNumber(account.account_number),
    account.coa_code ? `COA ${account.coa_code}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const isInactive = account.is_active === false;
  const isZero = account.balance === 0;

  const actionItems: ErpRowActionItem[] = [];
  if (account.coa_code) {
    actionItems.push({
      id: "view-ledger",
      label: "View Ledger",
      icon: BookOpen,
      onSelect: () => {
        router.push(`/finance/journals?coa=${encodeURIComponent(account.coa_code ?? "")}`);
      },
    });
  }
  if (canMutate && onEdit) {
    actionItems.push({
      id: "edit",
      label: "Edit Account",
      icon: Pencil,
      onSelect: () => onEdit(account),
    });
  }
  if (canMutate && onToggleStatus) {
    actionItems.push({
      id: "toggle-status",
      label: isInactive ? "Reactivate Account" : "Archive Account",
      icon: isInactive ? RotateCcw : Archive,
      tone: isInactive ? "accent" : "danger",
      onSelect: () => onToggleStatus(account),
    });
  }

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-2/40 sm:gap-x-4 sm:px-5 sm:py-4 md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1fr)_auto]">
      <span className="grid size-8 place-items-center rounded-[var(--erp-r-squircle)] border border-line bg-surface-2/60 text-muted sm:size-9">
        <Icon className="size-4" strokeWidth={1.75} aria-hidden />
      </span>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-ink">
          <span className="leading-snug sm:truncate">{account.name}</span>
          {isInactive ? (
            <span className="shrink-0 rounded-full bg-surface-2 px-2 py-px text-[10px] font-medium text-muted">
              Inactive
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs leading-snug text-muted md:truncate">
          {identity || (account.account_type === "BANK" ? "Bank account" : "Cash register")}
          {account.branch_name ? <span className="md:hidden"> · {account.branch_name}</span> : null}
        </p>
      </div>

      <div className="hidden min-w-0 md:block">
        <p className="truncate text-xs text-ink/85">{account.branch_name ?? "—"}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {account.last_reconciled_at
            ? `Reconciled ${formatDateId(account.last_reconciled_at)}`
            : "Not yet reconciled"}
        </p>
      </div>

      <div className="flex items-center justify-end gap-2">
        <p
          className={cn(
            "text-right font-mono text-sm font-semibold tabular-nums sm:text-[15px]",
            isZero ? "text-muted" : "text-ink",
          )}
        >
          {formatIdr(account.balance)}
        </p>
        {actionItems.length > 0 ? (
          <ErpRowActionMenu
            ariaLabel={`Actions for ${account.name}`}
            items={actionItems}
          />
        ) : null}
      </div>
    </li>
  );
}
