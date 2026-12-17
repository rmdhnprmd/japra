"use client";

import { Download, Pencil, Printer, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import {
  TaxAmendmentDetailContent,
  TaxAmendmentDetailSidebar,
} from "@/components/erp/finance/periods-claims/detail/TaxAmendmentDetailContent";
import { TaxAmendmentEditModal } from "@/components/erp/finance/periods-claims/detail/TaxAmendmentEditModal";
import { useTaxAmendmentDetail } from "@/components/erp/finance/periods-claims/detail/useTaxAmendmentDetail";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import { TAX_AMENDMENT_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpButton,
  ErpExternalLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadTaxAmendmentPdf,
  fetchTaxAmendmentPdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

export function TaxAmendmentDetailWorkspace({ recordId }: { recordId: string }) {
  const {
    data: record,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canFile,
    handleFile,
    handleUpdateDraft,
    handleDeleteDraft,
  } = useTaxAmendmentDetail(recordId);

  const [printOpen, setPrintOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isDraftEditable = Boolean(record && record.status !== "AMENDMENT_FILED" && canFile);

  const pdfFilename = record
    ? `spt-pembetulan-${record.tax_type.toLowerCase()}-${record.original_period_ym}.pdf`
    : "spt-pembetulan.pdf";

  const handleFetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!record) return { ok: false, error: "No tax amendment loaded." };
      return fetchTaxAmendmentPdfBlob(record.id, signal);
    },
    [record],
  );

  const handleDownloadPdf = useCallback(async () => {
    if (!record) return { ok: false, error: "No tax amendment loaded." };
    return downloadTaxAmendmentPdf(record.id, pdfFilename);
  }, [record, pdfFilename]);

  const title = record
    ? `${formatEnumLabel(record.tax_type)} · ${formatYearMonth(record.original_period_ym)}`
    : "Tax Amendment Details";
  const subtitle = record
    ? `${record.branch_name ?? "Branch"}${record.amended_period_ym ? ` · Amended in ${formatYearMonth(record.amended_period_ym)}` : ""}`
    : undefined;

  return (
    <>
      <ErpSplitDetailShell
        backHref="/finance/periods?tab=SPT"
        backLabel="Back to Tax Amendments"
        icon="finance"
        title={title}
        statusBadge={
          record ? (
            <ErpStatusBadge tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"} mono={false}>
              {formatEnumLabel(record.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          record ? (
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
              <ErpExternalLinkButton
                href={`/api/finance/tax-amendments/${record.id}/export`}
                variant="secondary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
              >
                <Download className="size-3.5" aria-hidden />
                <span>Export CSV</span>
              </ErpExternalLinkButton>
              {isDraftEditable ? (
                <>
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    rounded="lg"
                    disabled={submitting}
                    onClick={() => setEditOpen(true)}
                    className="gap-1.5"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                    <span>Edit Draft</span>
                  </ErpButton>
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    rounded="lg"
                    disabled={submitting}
                    onClick={() => setDeleteOpen(true)}
                    className="gap-1.5 text-danger-ink hover:bg-danger-soft"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    <span>Delete Draft</span>
                  </ErpButton>
                </>
              ) : null}
            </>
          ) : null
        }
        loading={loading}
        notFound={notFound}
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
          record?.trace ? <ErpDocumentTraceWidget trace={record.trace} variant="sheet" /> : null
        }
        mainCanvas={
          record ? (
            <TaxAmendmentDetailContent
              record={record}
              canFile={canFile}
              submitting={submitting}
              onFile={handleFile}
            />
          ) : null
        }
        dossierRail={record ? <TaxAmendmentDetailSidebar record={record} /> : null}
      />
      <ErpPrintPreviewModal
        open={printOpen}
        hasDocument={Boolean(record)}
        documentKey={record ? `tax-amendment:${record.id}:${record.status}` : ""}
        filename={pdfFilename}
        ariaLabel="Tax Amendment SPT Draft PDF preview"
        documentNumber={record ? `${record.tax_type} · ${record.original_period_ym}` : ""}
        title="SPT Pembetulan"
        subtitle={subtitle ?? ""}
        fetchPdfBlob={handleFetchPdfBlob}
        onDownloadPdf={handleDownloadPdf}
        downloadFallbackError="Failed to load Tax Amendment PDF."
        onClose={() => setPrintOpen(false)}
      />
      <TaxAmendmentEditModal
        open={editOpen}
        record={record}
        submitting={submitting}
        onClose={() => setEditOpen(false)}
        onSave={handleUpdateDraft}
      />
      <ErpSheetConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        titleId="tax-amendment-delete-modal-title"
        subtitle="Delete Draft"
        title="Delete SPT Pembetulan Draft?"
        submitting={submitting}
        confirmLabel={submitting ? "Deleting..." : "Delete Draft"}
        confirmVariant="danger"
        onConfirm={() => {
          void handleDeleteDraft().then((ok) => {
            if (ok) {
              setDeleteOpen(false);
            }
          });
        }}
      >
        <p className="text-xs leading-relaxed text-muted">
          Deleting an unfiled SPT Pembetulan draft removes it permanently before BPE filing.
          Filed records remain immutable.
        </p>
      </ErpSheetConfirmModal>
    </>
  );
}
