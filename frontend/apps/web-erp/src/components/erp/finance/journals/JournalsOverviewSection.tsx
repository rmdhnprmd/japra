"use client";

import type {
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { BookOpen, FileSpreadsheet, Plus } from "lucide-react";
import { JournalEntriesList } from "@/components/erp/finance/journals/JournalEntriesList";
import { JournalsSummaryStrip } from "@/components/erp/finance/journals/JournalsSummaryStrip";
import {
  JOURNAL_ROUTES,
  JOURNAL_SOURCE_OPTIONS,
  JOURNAL_STATUS_OPTIONS,
  type JournalCoaOption,
  type JournalStatusFilter,
  type JournalsSummary,
  pluralize,
} from "@/components/erp/finance/journals/journalUtils";
import { PendingManualJournalsCard } from "@/components/erp/finance/journals/PendingManualJournalsCard";
import {
  ErpButton,
  ErpInput,
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";

interface JournalsOverviewSectionProps {
  entries: JournalEntryDto[];
  totalEntryCount: number;
  filteredCount: number;
  pendingManual: PendingManualJournalApprovalDto[];
  summary: JournalsSummary;
  canCreateJournal: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  submitting: boolean;
  exportingCsv: boolean;
  onExportCsv: () => void;
  reverseError?: string | null;
  onClearReverseError?: () => void;
  filter: {
    search: string;
    sourceFilter: string;
    statusFilter: JournalStatusFilter;
    coaFilter: string;
    coaOptions: JournalCoaOption[];
    dateFrom: string;
    dateTo: string;
    isFiltered: boolean;
    setSearch: (value: string) => void;
    setSourceFilter: (value: string) => void;
    setStatusFilter: (value: JournalStatusFilter) => void;
    setCoaFilter: (value: string) => void;
    setDateFrom: (value: string) => void;
    setDateTo: (value: string) => void;
    resetFilters: () => void;
  };
  onReverse: (
    journalId: string,
    reason: string,
    postingDate?: string,
  ) => Promise<boolean>;
}

/**
 * Main overview flow inside the Journals page sheet: quiet headline summary,
 * pending approval drafts, and the filterable general ledger register.
 */
export function JournalsOverviewSection({
  entries,
  totalEntryCount,
  filteredCount,
  pendingManual,
  summary,
  canCreateJournal,
  refreshing,
  onRefresh,
  submitting,
  exportingCsv,
  onExportCsv,
  reverseError,
  onClearReverseError,
  filter,
  onReverse,
}: JournalsOverviewSectionProps) {
  if (totalEntryCount === 0 && pendingManual.length === 0) {
    return (
      <ErpEmptyState
        icon={BookOpen}
        title="No journal entries yet"
        description="Ledger postings appear automatically from operational transactions, or you can submit a balanced manual journal to the Approval Inbox."
        actions={
          canCreateJournal ? (
            <ErpLinkButton href={JOURNAL_ROUTES.create}>
              <Plus className="size-3.5" aria-hidden />
              <span>Manual Journal</span>
            </ErpLinkButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-10">
      <JournalsSummaryStrip summary={summary} />

      <PendingManualJournalsCard items={pendingManual} />

      <section className="space-y-4" aria-labelledby="journals-register-heading">
        <ErpSectionHeader
          id="journals-register-heading"
          title="General ledger"
          description="Immutable double-entry postings. Corrections are recorded as append-only reversals."
          meta={
            filter.isFiltered
              ? `${filteredCount} of ${pluralize(totalEntryCount, "entry", "entries")}`
              : pluralize(totalEntryCount, "entry", "entries")
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ErpRefreshButton
                refreshing={refreshing}
                onClick={onRefresh}
                size="sm"
                ariaLabel="Refresh journals"
              />
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onExportCsv}
                disabled={totalEntryCount === 0 || exportingCsv}
                aria-label="Export journals as CSV"
              >
                <FileSpreadsheet className="size-3.5" aria-hidden />
                <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
              </ErpButton>
              {canCreateJournal ? (
                <ErpLinkButton href={JOURNAL_ROUTES.create} variant="cta">
                  <Plus className="size-3.5" aria-hidden />
                  <span>Manual Journal</span>
                </ErpLinkButton>
              ) : null}
            </div>
          }
        />

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <ErpSearchInput
              id="journals-search"
              name="journals_search"
              aria-label="Search journal entries by number, description, or account"
              value={filter.search}
              onChange={(e) => filter.setSearch(e.target.value)}
              placeholder="Search journal #, description, account..."
              containerClassName="w-full sm:max-w-xs"
            />

            <div className="flex flex-wrap items-center gap-2">
              <ErpSegmentedControl<JournalStatusFilter>
                id="journals-status-filter"
                ariaLabel="Filter journals by status"
                size="sm"
                className="w-auto"
                options={JOURNAL_STATUS_OPTIONS}
                value={filter.statusFilter}
                onChange={filter.setStatusFilter}
              />

              <ErpSelect
                id="journals-source-filter"
                name="source_type"
                aria-label="Filter journals by source type"
                noMargin
                value={filter.sourceFilter}
                onChange={(e) => filter.setSourceFilter(e.target.value)}
                className="h-8 w-auto bg-surface py-1 text-xs"
              >
                {JOURNAL_SOURCE_OPTIONS.map((option) => (
                  <option key={option.value || "ALL"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </ErpSelect>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="journals-date-from"
                className="flex items-center gap-2 text-xs text-muted"
              >
                <span className="shrink-0">From</span>
                <ErpInput
                  id="journals-date-from"
                  name="date_from"
                  type="date"
                  sizeVariant="compact"
                  noMargin
                  value={filter.dateFrom}
                  onChange={(e) => filter.setDateFrom(e.target.value)}
                  className="w-36"
                />
              </label>

              <label
                htmlFor="journals-date-to"
                className="flex items-center gap-2 text-xs text-muted"
              >
                <span className="shrink-0">To</span>
                <ErpInput
                  id="journals-date-to"
                  name="date_to"
                  type="date"
                  sizeVariant="compact"
                  noMargin
                  value={filter.dateTo}
                  onChange={(e) => filter.setDateTo(e.target.value)}
                  className="w-36"
                />
              </label>

              <ErpSelect
                id="journals-coa-filter"
                name="coa_code"
                aria-label="Filter journals by COA account"
                noMargin
                value={filter.coaFilter}
                onChange={(e) => filter.setCoaFilter(e.target.value)}
                className="h-8 w-auto max-w-64 bg-surface py-1 text-xs"
              >
                <option value="">All accounts</option>
                {filter.coaOptions.map((account) => (
                  <option key={account.code} value={account.code}>
                    {account.code} — {account.name}
                  </option>
                ))}
              </ErpSelect>
            </div>

            {filter.isFiltered ? (
              <ErpButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={filter.resetFilters}
              >
                Reset
              </ErpButton>
            ) : null}
          </div>
        </div>

        <JournalEntriesList
          entries={entries}
          isFiltered={filter.isFiltered}
          canCreateJournal={canCreateJournal}
          submitting={submitting}
          reverseError={reverseError}
          onClearReverseError={onClearReverseError}
          onResetFilters={filter.resetFilters}
          onReverse={onReverse}
        />
      </section>
    </div>
  );
}
