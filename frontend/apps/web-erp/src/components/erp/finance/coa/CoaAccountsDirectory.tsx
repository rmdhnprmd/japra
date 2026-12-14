"use client";

import type { CoaAccountDto, CoaAccountType } from "@japra/api-contract";
import { BookMarked, Download, Plus, Scale } from "lucide-react";
import { CoaAccountRow } from "@/components/erp/finance/coa/CoaAccountRow";
import {
  COA_ROUTES,
  COA_STATUS_OPTIONS,
  COA_TYPE_FILTER_OPTIONS,
  type CoaAccountGroup,
  pluralize,
} from "@/components/erp/finance/coa/coaUtils";
import {
  ErpButton,
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import {
  ErpLedgerGroup,
  ErpLedgerPanel,
} from "@/components/erp/shared/ui/ErpLedgerPanel";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import type { CoaStatusFilter } from "@/lib/workspace/workspaceClient";

interface CoaAccountsDirectoryProps {
  groupedAccounts: CoaAccountGroup[];
  filteredCount: number;
  totalCount: number;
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
 * Filterable, classification-grouped Chart of Accounts directory rendered inside
 * a single hairline-divided `ErpLedgerPanel`.
 */
export function CoaAccountsDirectory({
  groupedAccounts,
  filteredCount,
  totalCount,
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
}: CoaAccountsDirectoryProps) {
  return (
    <section className="space-y-4" aria-labelledby="coa-directory-heading">
      <ErpSectionHeader
        id="coa-directory-heading"
        title="Account directory"
        description="Grouped by accounting classification and ordered by account code."
        meta={
          filter.isFiltered
            ? `${filteredCount} of ${pluralize(totalCount, "account")}`
            : pluralize(totalCount, "account")
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ErpRefreshButton
              refreshing={refreshing}
              onClick={onRefresh}
              size="sm"
              ariaLabel="Refresh Chart of Accounts"
            />
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              disabled={refreshing || exportingCsv}
              onClick={onExportCsv}
            >
              <Download className="size-3.5" aria-hidden />
              <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
            </ErpButton>
            {canManage ? (
              <>
                <ErpLinkButton href={COA_ROUTES.createOpeningBalance} variant="secondary">
                  <Scale className="size-3.5" aria-hidden />
                  <span>Opening Balance</span>
                </ErpLinkButton>
                <ErpLinkButton href={COA_ROUTES.createAccount} variant="cta">
                  <Plus className="size-3.5" aria-hidden />
                  <span>New Account</span>
                </ErpLinkButton>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ErpSearchInput
          id="coa-search"
          name="coa_search"
          aria-label="Search accounts by code or name"
          value={filter.search}
          onChange={(e) => filter.setSearch(e.target.value)}
          placeholder="Search code or account name..."
          containerClassName="w-full sm:max-w-xs"
        />

        <div className="flex flex-wrap items-center gap-2">
          <ErpSegmentedControl<CoaStatusFilter>
            id="coa-status-filter"
            ariaLabel="Filter accounts by status"
            size="sm"
            className="w-auto"
            options={COA_STATUS_OPTIONS}
            value={filter.statusFilter}
            onChange={filter.setStatusFilter}
          />

          <ErpSelect
            id="coa-type-filter"
            name="account_type"
            aria-label="Filter accounts by classification"
            noMargin
            value={filter.typeFilter}
            onChange={(e) =>
              filter.setTypeFilter(e.target.value as CoaAccountType | "")
            }
            className="h-8 w-auto bg-surface py-1 text-xs"
          >
            {COA_TYPE_FILTER_OPTIONS.map((option) => (
              <option key={option.value || "ALL"} value={option.value}>
                {option.label}
              </option>
            ))}
          </ErpSelect>
        </div>
      </div>

      {groupedAccounts.length === 0 ? (
        <ErpEmptyState
          icon={BookMarked}
          title={
            filter.isFiltered
              ? "No matching accounts"
              : "No Chart of Accounts entries yet"
          }
          description={
            filter.isFiltered
              ? "Try adjusting your search query, status scope, or account classification."
              : "Create custom branch or tenant accounts to structure general ledger postings."
          }
          actions={
            filter.isFiltered ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={filter.resetFilters}
              >
                Clear filters
              </ErpButton>
            ) : canManage ? (
              <ErpLinkButton href={COA_ROUTES.createAccount} variant="secondary">
                <Plus className="size-3.5" aria-hidden />
                <span>New Account</span>
              </ErpLinkButton>
            ) : undefined
          }
        />
      ) : (
        <ErpLedgerPanel>
          {groupedAccounts.map((group) => (
            <ErpLedgerGroup
              key={group.type}
              id={`coa-group-${group.type.toLowerCase()}`}
              label={group.label}
              count={group.items.length}
            >
              {group.items.map((account) => (
                <CoaAccountRow
                  key={account.id}
                  account={account}
                  canManage={canManage}
                  branchNameById={branchNameById}
                  onEdit={onEdit}
                  onToggleStatus={onToggleStatus}
                  onDelete={onDelete}
                />
              ))}
            </ErpLedgerGroup>
          ))}
        </ErpLedgerPanel>
      )}
    </section>
  );
}
