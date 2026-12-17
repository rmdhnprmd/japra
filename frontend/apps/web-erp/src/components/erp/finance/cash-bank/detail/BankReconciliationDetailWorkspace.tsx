"use client";

import { Ban, Printer, Scale } from "lucide-react";
import { useCallback, useState } from "react";
import { BankReconciliationDetailLinesSection } from "@/components/erp/finance/cash-bank/detail/BankReconciliationDetailLinesSection";
import { BankReconciliationDetailOverviewSection } from "@/components/erp/finance/cash-bank/detail/BankReconciliationDetailOverviewSection";
import { BankReconciliationDetailSidebar } from "@/components/erp/finance/cash-bank/detail/BankReconciliationDetailSidebar";
import { useBankReconciliationDetail } from "@/components/erp/finance/cash-bank/detail/useBankReconciliationDetail";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadBankReconciliationPdf,
  fetchBankReconciliationPdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

/**
 * Quiet Luxury Bank Reconciliation detail workspace built on ErpSplitDetailShell.
 */
export function BankReconciliationDetailWorkspace({ recId }: { recId: string }) {
  const {
    data: rec,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canMutate,
    isMatchable,
    hasVariance,
    lineStats,
    selectedIds,
    createAdj,
    setCreateAdj,
    adjNotes,
    setAdjNotes,
    allUnmatchedSelected,
    someUnmatchedSelected,
    toggleLine,
    toggleAllUnmatched,
    canSubmitMatch,
    handleSubmitMatch,
    handleCancelReconciliation,
  } = useBankReconciliationDetail(recId);

  const [printOpen, setPrintOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const pdfFilename = rec
    ? `bank-reconciliation-${rec.reconciliation_number.toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}.pdf`
    : "bank-reconciliation.pdf";

  const handleFetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!rec) return { ok: false, error: "No bank reconciliation loaded." };
      return fetchBankReconciliationPdfBlob(rec.id, signal);
    },
    [rec],
  );

  const handleDownloadPdf = useCallback(async () => {
    if (!rec) return { ok: false, error: "No bank reconciliation loaded." };
    return downloadBankReconciliationPdf(rec.id, pdfFilename);
  }, [rec, pdfFilename]);

  const subtitle = rec
    ? [
        rec.account_name ?? "Bank Account",
        rec.branch_name,
        formatDateId(rec.statement_date),
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <>
      <ErpSplitDetailShell
        backHref="/finance/cash-bank"
        backLabel="Back to Cash & Bank"
        icon="finance"
        title={rec ? rec.reconciliation_number : "Bank Reconciliation Details"}
        statusBadge={
          rec ? (
            <ErpStatusBadge
              tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"}
              mono={false}
            >
              {formatEnumLabel(rec.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          rec ? (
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
              {isMatchable && canMutate ? (
                <>
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    rounded="lg"
                    disabled={submitting}
                    onClick={() => setCancelConfirmOpen(true)}
                    className="gap-1.5 text-danger-ink hover:bg-danger-soft"
                  >
                    <Ban className="size-3.5" aria-hidden />
                    <span>Cancel Draft</span>
                  </ErpButton>
                  <ErpButton
                    type="button"
                    variant="cta"
                    size="sm"
                    rounded="lg"
                    disabled={!canSubmitMatch}
                    onClick={() => void handleSubmitMatch()}
                    className="gap-1.5"
                  >
                    <Scale className="size-3.5" aria-hidden />
                    <span>
                      {submitting
                        ? "Submitting..."
                        : hasVariance
                          ? "Match & Escalate"
                          : "Match & Reconcile"}
                    </span>
                  </ErpButton>
                </>
              ) : null}
            </>
          ) : null
        }
      loading={loading}
      notFound={notFound}
      notFoundMessage="The requested Bank Reconciliation could not be found or is outside your current branch scope."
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
        rec?.trace ? <ErpDocumentTraceWidget trace={rec.trace} variant="sheet" /> : null
      }
      mainCanvas={
        rec ? (
          <ErpSplitFormCanvas>
            <BankReconciliationDetailOverviewSection rec={rec} />
            <BankReconciliationDetailLinesSection
              rec={rec}
              lineStats={lineStats}
              isMatchable={isMatchable}
              hasVariance={hasVariance}
              canMutate={canMutate}
              submitting={submitting}
              selectedIds={selectedIds}
              createAdj={createAdj}
              adjNotes={adjNotes}
              allUnmatchedSelected={allUnmatchedSelected}
              someUnmatchedSelected={someUnmatchedSelected}
              canSubmitMatch={canSubmitMatch}
              onToggleLine={toggleLine}
              onToggleAllUnmatched={toggleAllUnmatched}
              onCreateAdjChange={setCreateAdj}
              onAdjNotesChange={setAdjNotes}
              onSubmitMatch={handleSubmitMatch}
            />
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={
        rec ? (
          <BankReconciliationDetailSidebar
            rec={rec}
            lineStats={lineStats}
            hasVariance={hasVariance}
          />
        ) : null
      }
    />
      <ErpPrintPreviewModal
        open={printOpen}
        hasDocument={Boolean(rec)}
        documentKey={rec ? `bank-rec:${rec.id}:${rec.status}:${rec.difference_amount}` : ""}
        filename={pdfFilename}
        ariaLabel="Bank Reconciliation PDF preview"
        documentNumber={rec?.reconciliation_number ?? ""}
        title="Bank Reconciliation"
        subtitle={subtitle ?? ""}
        fetchPdfBlob={handleFetchPdfBlob}
        onDownloadPdf={handleDownloadPdf}
        downloadFallbackError="Failed to load Bank Reconciliation PDF."
        onClose={() => setPrintOpen(false)}
      />
      <ErpSheetConfirmModal
        open={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        titleId="bank-rec-cancel-modal-title"
        subtitle="Cancel Reconciliation"
        code={rec?.reconciliation_number}
        title={rec ? `Cancel ${rec.reconciliation_number}?` : "Cancel Reconciliation?"}
        submitting={submitting}
        confirmLabel={submitting ? "Cancelling..." : "Confirm Cancel"}
        confirmVariant="danger"
        onConfirm={() => {
          void handleCancelReconciliation().then((ok) => {
            if (ok) {
              setCancelConfirmOpen(false);
            }
          });
        }}
      >
        <p className="text-xs leading-relaxed text-muted">
          This marks the statement reconciliation draft as Cancelled so you can start a fresh
          reconciliation for this Cash/Bank account.
        </p>
      </ErpSheetConfirmModal>
    </>
  );
}
