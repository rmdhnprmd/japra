"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import {
  ErpDocumentCardFooter,
  ErpDownloadPdfButton,
  ErpPrintPdfButton,
} from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SalesInvoiceCardActionsProps {
  invoice: SalesInvoiceDto;
  isOpen: boolean;
  canVerifyAr: boolean;
  canRequestFallback?: boolean;
  isSelfMaker: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onToggleVerify: (inv: SalesInvoiceDto) => void;
  onRequestFallback: (inv: SalesInvoiceDto) => void;
}

export function SalesInvoiceCardActions({
  invoice: inv,
  isOpen,
  canVerifyAr,
  canRequestFallback = true,
  isSelfMaker,
  submitting,
  isDownloading,
  onPreviewPrint,
  onDownloadPdf,
  onToggleVerify,
  onRequestFallback,
}: SalesInvoiceCardActionsProps) {
  return (
    <ErpDocumentCardFooter
      left={
        <>
          <ErpPrintPdfButton
            label="Print / PDF"
            disabled={submitting}
            onClick={() => onPreviewPrint(inv)}
            title="Preview or print Sales Invoice"
          />
          <ErpDownloadPdfButton
            loading={isDownloading}
            onClick={() => onDownloadPdf(inv)}
            title="Download Sales Invoice PDF directly"
          />
        </>
      }
      right={
        isOpen ? (
          <>
            {canRequestFallback ? (
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => onRequestFallback(inv)}
                className="bg-transparent"
              >
                Escalate to Tenant Admin
              </ErpButton>
            ) : null}

            {canVerifyAr && !isSelfMaker ? (
              <ErpButton
                size="sm"
                disabled={submitting}
                onClick={() => onToggleVerify(inv)}
                className="px-3.5"
              >
                Verify AR Settlement
              </ErpButton>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
