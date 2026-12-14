"use client";

import type {
  CoaAccountDto,
  CoaAccountType,
  OpeningBalanceSubmissionDto,
} from "@japra/api-contract";
import { BookMarked, Plus } from "lucide-react";
import { CoaAccountsDirectory } from "@/components/erp/finance/coa/CoaAccountsDirectory";
import { CoaSummaryStrip } from "@/components/erp/finance/coa/CoaSummaryStrip";
import {
  COA_ROUTES,
  type CoaAccountGroup,
  type CoaWorkspaceSummary,
} from "@/components/erp/finance/coa/coaUtils";
import { OpeningBalanceSubmissionsCard } from "@/components/erp/finance/coa/OpeningBalanceSubmissionsCard";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import type { CoaStatusFilter } from "@/lib/workspace/workspaceClient";

interface CoaOverviewSectionProps {
  summary: CoaWorkspaceSummary;
  submissions: OpeningBalanceSubmissionDto[];
  groupedAccounts: CoaAccountGroup[];
  filteredCount: number;
  totalAccountCount: number;
  canManage: boolean;
  branchNameById: ReadonlyMap<string, string>;
  refreshing: boolean;
  onRefresh: () => void;
  exportingCsv: boolean;
  onExportCsv: () => void;
  filter: {
    search: string;
    statusFilter: CoaStatusFilter;
    typeFilter: CoaAccountType | "";
    isFiltered: boolean;
    setSearch: (value: string) => void;
    setStatusFilter: (value: CoaStatusFilter) => void;
    setTypeFilter: (value: CoaAccountType | "") => void;
    resetFilters: () => void;
  };
  onEdit: (account: CoaAccountDto) => void;
  onToggleStatus: (account: CoaAccountDto) => void;
  onDelete: (account: CoaAccountDto) => void;
}

/**
 * Main overview flow inside the Chart of Accounts sheet: statement-style summary,
 * pending/recent opening balance submissions, and the grouped account directory.
 */
export function CoaOverviewSection({
  summary,
  submissions,
  groupedAccounts,
  filteredCount,
  totalAccountCount,
  canManage,
  branchNameById,
  refreshing,
  onRefresh,
  exportingCsv,
  onExportCsv,
  filter,
  onEdit,
  onToggleStatus,
  onDelete,
}: CoaOverviewSectionProps) {
  if (totalAccountCount === 0 && submissions.length === 0) {
    return (
      <ErpEmptyState
        icon={BookMarked}
        title="No Chart of Accounts yet"
        description="Configure tenant or branch-scoped ledger accounts to organize postings and submit balanced opening balances."
        actions={
          canManage ? (
            <ErpLinkButton href={COA_ROUTES.createAccount}>
              <Plus className="size-3.5" aria-hidden />
              <span>New Account</span>
            </ErpLinkButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-10">
      <CoaSummaryStrip summary={summary} />

      <OpeningBalanceSubmissionsCard submissions={submissions} />

      <CoaAccountsDirectory
        groupedAccounts={groupedAccounts}
        filteredCount={filteredCount}
        totalCount={totalAccountCount}
        canManage={canManage}
        branchNameById={branchNameById}
        refreshing={refreshing}
        onRefresh={onRefresh}
        exportingCsv={exportingCsv}
        onExportCsv={onExportCsv}
        filter={filter}
        onEdit={onEdit}
        onToggleStatus={onToggleStatus}
        onDelete={onDelete}
      />
    </div>
  );
}
