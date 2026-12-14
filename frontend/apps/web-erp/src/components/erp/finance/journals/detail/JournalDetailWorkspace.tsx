"use client";

import { Copy, Printer, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { JournalDetailLinesSection } from "@/components/erp/finance/journals/detail/JournalDetailLinesSection";
import { JournalDetailOverviewSection } from "@/components/erp/finance/journals/detail/JournalDetailOverviewSection";
import { JournalDetailReverseSection } from "@/components/erp/finance/journals/detail/JournalDetailReverseSection";
import { JournalDetailSidebar } from "@/components/erp/finance/journals/detail/JournalDetailSidebar";
import { buildJournalHeaderSubtitle } from "@/components/erp/finance/journals/detail/journalDetailUtils";
import { useJournalDetail } from "@/components/erp/finance/journals/detail/useJournalDetail";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  downloadJournalPdf,
  fetchJournalPdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

/**
 * Quiet Luxury Journal Entry detail workspace built on ErpSplitDetailShell.
 */
export function JournalDetailWorkspace({ journalId }: { journalId: string }) {
  const {
    data: entry,
    statusMeta,
    lineSummary,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canCreateJournal,
    canReverse,
    showReverseForm,
    toggleReverseForm,
    closeReverseForm,
    handleReverse,
  } = useJournalDetail(journalId);

  const reverseSectionRef = useRef<HTMLElement | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const pdfFilename = entry
    ? `journal-voucher-${entry.journal_number.toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}.pdf`
    : "journal-voucher.pdf";

  const handleFetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!entry) return { ok: false, error: "No journal entry loaded." };
      return fetchJournalPdfBlob(entry.id, signal);
    },
    [entry],
  );

  const handleDownloadPdf = useCallback(async () => {
    if (!entry) return { ok: false, error: "No journal entry loaded." };
    return downloadJournalPdf(entry.id, pdfFilename);
  }, [entry, pdfFilename]);

  useEffect(() => {
    if (!showReverseForm || !canReverse) return;
    const frameId = window.requestAnimationFrame(() => {
      const target = reverseSectionRef.current;
      if (!target) return;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [showReverseForm, canReverse]);

  return (
    <>
      <ErpSplitDetailShell
        backHref={JOURNAL_ROUTES.list}
        backLabel="Back to Journals"
        icon="finance"
        title={entry ? entry.journal_number : "Journal Entry Details"}
        statusBadge={
          entry && statusMeta ? (
            <ErpStatusBadge tone={statusMeta.tone} mono={false}>
              {statusMeta.label}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={entry ? buildJournalHeaderSubtitle(entry) : undefined}
        headerActions={
          entry ? (
            <>
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => setPrintOpen(true)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print PDF</span>
              </ErpButton>
              {canCreateJournal ? (
                <ErpLinkButton
                  href={`${JOURNAL_ROUTES.create}?duplicate=${entry.id}`}
                  variant="secondary"
                  size="sm"
                  rounded="lg"
                  className="gap-1.5"
                >
                  <Copy className="size-3.5" aria-hidden />
                  <span>Duplicate</span>
                </ErpLinkButton>
              ) : null}
              {canReverse ? (
                <ErpButton
                  type="button"
                  variant={showReverseForm ? "secondary" : "cta"}
                  size="sm"
                  rounded="lg"
                  disabled={submitting}
                  onClick={toggleReverseForm}
                  className="gap-1.5"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  <span>
                    {showReverseForm ? "Close Reversal Form" : "Append Reversal"}
                  </span>
                </ErpButton>
              ) : null}
            </>
          ) : null
        }
      loading={loading}
      notFound={notFound}
      notFoundMessage="The requested Journal Entry could not be found or is outside your current branch scope."
      errorMessage={feedback.errorMessage}
      onDismissError={() => feedback.setErrorMessage(null)}
      notice={feedback.notice}
      onDismissNotice={() => feedback.setNotice(null)}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      topBand={
        entry?.trace ? (
          <ErpDocumentTraceWidget trace={entry.trace} variant="sheet" />
        ) : null
      }
      mainCanvas={
        entry && lineSummary ? (
          <ErpSplitFormCanvas>
            <JournalDetailOverviewSection entry={entry} />

            {canReverse ? (
              <JournalDetailReverseSection
                entry={entry}
                open={showReverseForm}
                sectionRef={reverseSectionRef}
                submitting={submitting}
                onClose={closeReverseForm}
                onConfirm={async (reason, postingDate) => {
                  await handleReverse(reason, postingDate);
                }}
              />
            ) : null}

            <JournalDetailLinesSection entry={entry} lineSummary={lineSummary} />
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={
        entry && lineSummary ? (
          <JournalDetailSidebar entry={entry} lineSummary={lineSummary} />
        ) : null
      }
    />
      <ErpPrintPreviewModal
        open={printOpen}
        hasDocument={Boolean(entry)}
        documentKey={entry ? `journal-voucher:${entry.id}:${entry.status}` : ""}
        filename={pdfFilename}
        ariaLabel="Journal Voucher PDF preview"
        documentNumber={entry?.journal_number ?? ""}
        title="Journal Voucher"
        subtitle={entry ? buildJournalHeaderSubtitle(entry) : ""}
        fetchPdfBlob={handleFetchPdfBlob}
        onDownloadPdf={handleDownloadPdf}
        downloadFallbackError="Failed to load Journal Voucher PDF."
        onClose={() => setPrintOpen(false)}
      />
    </>
  );
}
