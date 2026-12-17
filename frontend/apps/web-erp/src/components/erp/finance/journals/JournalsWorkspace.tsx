"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { JournalsOverviewSection } from "@/components/erp/finance/journals/JournalsOverviewSection";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import { useJournalsWorkspace } from "@/components/erp/finance/journals/useJournalsWorkspace";
import { ErpCtaPillLink } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

const LOADING_MESSAGE = "Loading General Ledger...";

function JournalsWorkspaceContent() {
  const {
    pagedEntries,
    filteredCount,
    totalEntryCount,
    pendingManual,
    summary,
    canCreateJournal,
    loading,
    reload,
    submitting,
    exportingCsv,
    feedback,
    redirectBanner,
    paginationProps,
    filter,
    handleReverse,
    handleExportCsv,
  } = useJournalsWorkspace();

  return (
    <ErpListWorkspaceShell
      title="Journals"
      description="Immutable general ledger postings, manual adjustments routed through approval, and append-only reversals."
      headerActions={
        canCreateJournal ? (
          <ErpCtaPillLink href={JOURNAL_ROUTES.create}>
            <span>Manual Journal</span>
          </ErpCtaPillLink>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage={LOADING_MESSAGE}
      pagination={paginationProps}
    >
      <JournalsOverviewSection
        entries={pagedEntries}
        totalEntryCount={totalEntryCount}
        filteredCount={filteredCount}
        pendingManual={pendingManual}
        summary={summary}
        canCreateJournal={canCreateJournal}
        refreshing={loading}
        onRefresh={() => void reload()}
        submitting={submitting}
        exportingCsv={exportingCsv}
        onExportCsv={() => void handleExportCsv()}
        reverseError={
          feedback.errorMessage ?? feedback.blockPayload?.user_message ?? null
        }
        onClearReverseError={feedback.clearFeedback}
        filter={filter}
        onReverse={handleReverse}
      />
    </ErpListWorkspaceShell>
  );
}

export function JournalsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <JournalsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
