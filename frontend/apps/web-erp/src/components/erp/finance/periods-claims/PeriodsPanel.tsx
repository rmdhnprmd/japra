"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import { CalendarPlus, CalendarRange } from "lucide-react";
import { PeriodCard } from "@/components/erp/finance/periods-claims/PeriodCard";
import {
  PERIOD_STATUS_OPTIONS,
  type PeriodStatusFilter,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import {
  PeriodsClaimsRegisterShell,
  type RegisterTableColumn,
} from "@/components/erp/finance/periods-claims/PeriodsClaimsRegisterShell";
import { PeriodTableRow } from "@/components/erp/finance/periods-claims/PeriodTableRow";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

const COLUMNS: ReadonlyArray<RegisterTableColumn> = [
  { key: "period", label: "Period" },
  { key: "branch", label: "Branch" },
  { key: "lock", label: "Lock & window" },
  { key: "reopens", label: "Reopens" },
  { key: "status", label: "Status", align: "right" },
  { key: "actions", label: "", align: "right" },
];

interface PeriodsPanelProps {
  periods: AccountingPeriodDto[];
  totalCount: number;
  canDirectLock: boolean;
  canRequestLock: boolean;
  canEnsure?: boolean;
  submitting: boolean;
  filter: {
    search: string;
    statusFilter: PeriodStatusFilter;
    isFiltered: boolean;
    setSearch: (value: string) => void;
    setStatusFilter: (value: PeriodStatusFilter) => void;
    resetFilters: () => void;
  };
  onOpenEnsureModal: () => void;
  onLockPeriod: (periodId: string) => Promise<boolean>;
  onRequestLock: (periodId: string) => Promise<boolean>;
}

/**
 * Responsive accounting periods register: filterable toolbar, mobile cards below `lg`,
 * and a sticky-header ledger table (`ErpTableShell`) on desktop.
 */
export function PeriodsPanel({
  periods,
  totalCount,
  canDirectLock,
  canRequestLock,
  canEnsure = false,
  submitting,
  filter,
  onOpenEnsureModal,
  onLockPeriod,
  onRequestLock,
}: PeriodsPanelProps) {
  return (
    <PeriodsClaimsRegisterShell<AccountingPeriodDto, PeriodStatusFilter>
      headingId="periods-register-heading"
      title="Accounting periods"
      description="Monthly fiscal periods enforced by 0-override pre-lock guards and 48-hour reopen windows."
      itemLabelSingular="period"
      items={periods}
      totalCount={totalCount}
      paginationDisabled={submitting}
      searchConfig={{
        id: "periods-search",
        name: "periods_search",
        ariaLabel: "Search accounting periods by month or branch",
        placeholder: "Search month (YYYY-MM) or branch...",
        value: filter.search,
        onChange: filter.setSearch,
      }}
      statusConfig={{
        id: "periods-status-filter",
        ariaLabel: "Filter periods by status",
        options: PERIOD_STATUS_OPTIONS,
        value: filter.statusFilter,
        onChange: filter.setStatusFilter,
      }}
      isFiltered={filter.isFiltered}
      onResetFilters={filter.resetFilters}
      emptyState={{
        icon: CalendarRange,
        emptyTitle: "No accounting periods opened yet",
        emptyDescription:
          "Open an accounting period for this branch scope to track postings, pre-lock guards, and fiscal locks.",
        filteredTitle: "No matching accounting periods",
        filteredDescription: "Try adjusting your search query or status filter.",
        emptyActions: canEnsure ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenEnsureModal}
          >
            <CalendarPlus className="size-3.5" aria-hidden />
            <span>Open Period</span>
          </ErpButton>
        ) : undefined,
      }}
      columns={COLUMNS}
      hasActionColumn
      minWidthClassName="min-w-[820px] border-collapse"
      renderMobileCard={(period) => (
        <PeriodCard
          key={period.id}
          period={period}
          canDirectLock={canDirectLock}
          canRequestLock={canRequestLock}
          submitting={submitting}
          onLockPeriod={onLockPeriod}
          onRequestLock={onRequestLock}
        />
      )}
      renderTableRow={(period) => (
        <PeriodTableRow
          key={period.id}
          period={period}
          canDirectLock={canDirectLock}
          canRequestLock={canRequestLock}
          submitting={submitting}
          onLockPeriod={onLockPeriod}
          onRequestLock={onRequestLock}
        />
      )}
    />
  );
}
