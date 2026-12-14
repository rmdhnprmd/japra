"use client";

import type { EmployeeShortageClaimDto } from "@japra/api-contract";
import { Download, ShieldAlert } from "lucide-react";
import {
  CLAIM_STATUS_OPTIONS,
  type ClaimStatusFilter,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import {
  PeriodsClaimsRegisterShell,
  type RegisterTableColumn,
} from "@/components/erp/finance/periods-claims/PeriodsClaimsRegisterShell";
import { ShortageClaimCard } from "@/components/erp/finance/periods-claims/ShortageClaimCard";
import { ShortageClaimTableRow } from "@/components/erp/finance/periods-claims/ShortageClaimTableRow";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

const COLUMNS: ReadonlyArray<RegisterTableColumn> = [
  { key: "claim", label: "Claim" },
  { key: "employee", label: "Employee & branch" },
  { key: "settlement", label: "Settlement" },
  { key: "total", label: "Total claim", align: "right" },
  { key: "remaining", label: "Remaining", align: "right" },
  { key: "status", label: "Status", align: "right" },
];

interface ShortageClaimsPanelProps {
  claims: EmployeeShortageClaimDto[];
  totalCount: number;
  exportingCsv?: boolean;
  onExportCsv?: () => void;
  filter: {
    search: string;
    statusFilter: ClaimStatusFilter;
    isFiltered: boolean;
    setSearch: (value: string) => void;
    setStatusFilter: (value: ClaimStatusFilter) => void;
    resetFilters: () => void;
  };
}

/**
 * Responsive Employee Shortage Claims register: filter toolbar, mobile cards below `lg`,
 * and desktop table (`ErpTableShell`).
 */
export function ShortageClaimsPanel({
  claims,
  totalCount,
  exportingCsv = false,
  onExportCsv,
  filter,
}: ShortageClaimsPanelProps) {
  return (
    <PeriodsClaimsRegisterShell<EmployeeShortageClaimDto, ClaimStatusFilter>
      headingId="shortage-claims-register-heading"
      title="Shortage claims"
      description="Cashier till discrepancies and inventory shortage claims settled via cash, payroll deduction, or approved write-off."
      itemLabelSingular="claim"
      items={claims}
      totalCount={totalCount}
      headerActions={
        onExportCsv ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            className="gap-1.5"
            disabled={exportingCsv}
            onClick={onExportCsv}
          >
            <Download className="size-3.5" aria-hidden />
            <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>
        ) : undefined
      }
      searchConfig={{
        id: "shortage-claims-search",
        name: "shortage_claims_search",
        ariaLabel: "Search shortage claims by ID, employee, branch, or source",
        placeholder: "Search claim #, employee, branch...",
        value: filter.search,
        onChange: filter.setSearch,
      }}
      statusConfig={{
        id: "shortage-claims-status-filter",
        ariaLabel: "Filter shortage claims by settlement status",
        options: CLAIM_STATUS_OPTIONS,
        value: filter.statusFilter,
        onChange: filter.setStatusFilter,
      }}
      isFiltered={filter.isFiltered}
      onResetFilters={filter.resetFilters}
      emptyState={{
        icon: ShieldAlert,
        emptyTitle: "No employee shortage claims recorded",
        emptyDescription:
          "Shortage claims are generated automatically when a cashier shift or stock audit closes with an unresolved variance.",
        filteredTitle: "No matching shortage claims",
        filteredDescription:
          "Try adjusting your search query or settlement status filter.",
      }}
      columns={COLUMNS}
      minWidthClassName="min-w-[820px] border-collapse"
      renderMobileCard={(claim) => (
        <ShortageClaimCard key={claim.id} claim={claim} />
      )}
      renderTableRow={(claim) => (
        <ShortageClaimTableRow key={claim.id} claim={claim} />
      )}
    />
  );
}
