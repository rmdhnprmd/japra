"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { FileSpreadsheet, Plus } from "lucide-react";
import {
  PERIODS_CLAIMS_ROUTES,
  TAX_STATUS_OPTIONS,
  type TaxStatusFilter,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import {
  PeriodsClaimsRegisterShell,
  type RegisterTableColumn,
} from "@/components/erp/finance/periods-claims/PeriodsClaimsRegisterShell";
import { TaxAmendmentCard } from "@/components/erp/finance/periods-claims/TaxAmendmentCard";
import { TaxAmendmentTableRow } from "@/components/erp/finance/periods-claims/TaxAmendmentTableRow";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

const COLUMNS: ReadonlyArray<RegisterTableColumn> = [
  { key: "filing", label: "Filing" },
  { key: "branch", label: "Branch & scope" },
  { key: "bpe", label: "BPE receipt" },
  { key: "dpp", label: "DPP", align: "right" },
  { key: "tax", label: "Tax amount", align: "right" },
  { key: "status", label: "Status", align: "right" },
  { key: "actions", label: "", align: "right" },
];

interface TaxAmendmentsPanelProps {
  records: TaxAmendmentRecordDto[];
  totalCount: number;
  canCreate?: boolean;
  filter: {
    search: string;
    statusFilter: TaxStatusFilter;
    isFiltered: boolean;
    setSearch: (value: string) => void;
    setStatusFilter: (value: TaxStatusFilter) => void;
    resetFilters: () => void;
  };
}

/**
 * Responsive Tax Amendments (SPT Pembetulan) register: filter toolbar, mobile cards below `lg`,
 * and desktop table (`ErpTableShell`).
 */
export function TaxAmendmentsPanel({
  records,
  totalCount,
  canCreate = false,
  filter,
}: TaxAmendmentsPanelProps) {
  return (
    <PeriodsClaimsRegisterShell<TaxAmendmentRecordDto, TaxStatusFilter>
      headingId="tax-amendments-register-heading"
      title="Tax amendments"
      description="Post-lock SPT Pembetulan filings, CSV exports, and BPE receipt tracking."
      itemLabelSingular="filing"
      items={records}
      totalCount={totalCount}
      searchConfig={{
        id: "tax-amendments-search",
        name: "tax_amendments_search",
        ariaLabel: "Search tax amendments by type, period, BPE, or branch",
        placeholder: "Search tax type, period, BPE #...",
        value: filter.search,
        onChange: filter.setSearch,
      }}
      statusConfig={{
        id: "tax-amendments-status-filter",
        ariaLabel: "Filter tax amendments by filing status",
        options: TAX_STATUS_OPTIONS,
        value: filter.statusFilter,
        onChange: filter.setStatusFilter,
      }}
      isFiltered={filter.isFiltered}
      onResetFilters={filter.resetFilters}
      emptyState={{
        icon: FileSpreadsheet,
        emptyTitle: "No tax amendments drafted yet",
        emptyDescription:
          "Draft a Tax Amendment (SPT Pembetulan) when a locked tax period requires retroactive correction.",
        filteredTitle: "No matching tax amendments",
        filteredDescription: "Try adjusting your search query or status filter.",
        emptyActions: canCreate ? (
          <ErpLinkButton
            href={PERIODS_CLAIMS_ROUTES.createTaxAmendment}
            variant="secondary"
            size="sm"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>New Tax Amendment</span>
          </ErpLinkButton>
        ) : undefined,
      }}
      columns={COLUMNS}
      hasActionColumn
      minWidthClassName="min-w-[860px] border-collapse"
      renderMobileCard={(record) => (
        <TaxAmendmentCard key={record.id} record={record} />
      )}
      renderTableRow={(record) => (
        <TaxAmendmentTableRow key={record.id} record={record} />
      )}
    />
  );
}
