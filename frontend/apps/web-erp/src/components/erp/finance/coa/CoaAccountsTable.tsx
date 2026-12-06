"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { Archive, Lock, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ErpTabBar,
  type ErpButtonTabItem,
} from "@/components/erp/shared/navigation/ErpTabBar";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import type { CoaStatusFilter } from "@/lib/workspace/workspaceClient";

interface CoaAccountsTableProps {
  accounts: CoaAccountDto[];
  canManage: boolean;
  onEdit: (account: CoaAccountDto) => void;
  onToggleStatus: (account: CoaAccountDto) => void;
  onDelete: (account: CoaAccountDto) => void;
}

const STATUS_FILTERS: Array<{ value: CoaStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
];

export function CoaAccountsTable({
  accounts,
  canManage,
  onEdit,
  onToggleStatus,
  onDelete,
}: CoaAccountsTableProps) {
  const [statusFilter, setStatusFilter] = useState<CoaStatusFilter>("all");

  const counts = useMemo(() => {
    let active = 0;
    let archived = 0;
    for (const account of accounts) {
      if (account.is_active) active += 1;
      else archived += 1;
    }
    return { all: accounts.length, active, archived };
  }, [accounts]);

  const statusTabItems = useMemo<ReadonlyArray<ErpButtonTabItem<CoaStatusFilter>>>(
    () =>
      STATUS_FILTERS.map((item) => ({
        key: item.value,
        label: item.label,
        count: counts[item.value],
      })),
    [counts],
  );

  const filteredAccounts = useMemo(() => {
    if (statusFilter === "active") return accounts.filter((a) => a.is_active);
    if (statusFilter === "archived") return accounts.filter((a) => !a.is_active);
    return accounts;
  }, [accounts, statusFilter]);

  function buildRowActions(account: CoaAccountDto): ErpRowActionItem[] {
    const items: ErpRowActionItem[] = [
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
    <div className="space-y-3">
      <ErpTabBar<CoaStatusFilter>
        ariaLabel="Filter accounts by status"
        activeKey={statusFilter}
        onChange={setStatusFilter}
        items={statusTabItems}
      />

      <ErpTableShell
        isEmpty={filteredAccounts.length === 0}
        emptyMessage={
          statusFilter === "archived"
            ? "No archived Chart of Accounts entries."
            : "No Chart of Accounts entries found."
        }
        head={
          <tr>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">Account Name</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Flags</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {filteredAccounts.map((a) => (
          <tr
            key={a.id}
            className={
              a.is_active
                ? "hover:bg-surface-2/40"
                : "bg-surface-2/25 opacity-75 hover:bg-surface-2/50"
            }
          >
            <td className="px-4 py-2.5 font-mono font-semibold text-accent">
              {a.code}
            </td>
            <td className="px-4 py-2.5 text-ink">{a.name}</td>
            <td className="px-4 py-2.5 text-[11px] font-medium text-muted">
              {a.account_type === "COGS" ? "COGS" : formatEnumLabel(a.account_type)}
            </td>
            <td className="px-4 py-2.5">
              <ErpStatusBadge tone={a.is_active ? "mint" : "neutral"}>
                {a.is_active ? "Active" : "Archived"}
              </ErpStatusBadge>
            </td>
            <td className="px-4 py-2.5 font-mono text-[10.5px] text-muted">
              {a.is_system_account ? "System" : "Custom"}
              {a.branch_id ? " · Branch-Scoped" : ""}
              {a.is_interbranch_clearing ? " · Interbranch Eliminated" : ""}
              {!a.is_system_account && a.is_used ? " · In Use" : ""}
            </td>
            <td className="px-4 py-2.5 text-right">
              {a.is_system_account ? (
                <ErpStatusBadge
                  tone="surface"
                  title="System accounts are locked and cannot be edited, archived, or deleted."
                >
                  <Lock className="size-3" aria-hidden />
                  <span>System</span>
                </ErpStatusBadge>
              ) : canManage ? (
                <div className="inline-flex justify-end">
                  <ErpRowActionMenu
                    ariaLabel={`Actions for COA ${a.code}`}
                    items={buildRowActions(a)}
                  />
                </div>
              ) : (
                <span className="font-mono text-[10.5px] text-muted">—</span>
              )}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </div>
  );
}
