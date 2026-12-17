"use client";

import type { CustomerReceiptDetailDto } from "@japra/api-contract";
import { ArrowUpRight, Download, Receipt } from "lucide-react";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  useErpFileDownload,
  useErpPdfDownload,
} from "@/components/erp/shared/hooks/useErpPdfDownload";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  downloadCustomerReceiptPaymentProof,
  downloadCustomerReceiptPdf,
  fetchCustomerReceiptDetail,
} from "@/lib/workspace/workspaceClient";
import {
  CustomerReceiptDossierRail,
  CustomerReceiptMainCanvas,
  receiptTypeLabel,
  receiptTypeTone,
} from "./CustomerReceiptDetailSections";

export function CustomerReceiptDetailWorkspace({
  receiptId,
}: {
  receiptId: string;
}) {
  const detail = useErpDocumentDetail<CustomerReceiptDetailDto>({
    documentId: receiptId,
    fetcher: fetchCustomerReceiptDetail,
    errorFallback: "Failed to load Customer Receipt details.",
  });

  const receipt = detail.data;
  const clearError = () => detail.feedback.setErrorMessage(null);

  const { downloadingPdf, handleDownloadPdf } =
    useErpPdfDownload<CustomerReceiptDetailDto>({
      downloader: (doc, filename) => downloadCustomerReceiptPdf(doc.id, filename),
      getFilename: (doc) => `${doc.receipt_number}.pdf`,
      onBeforeDownload: clearError,
      onError: detail.feedback.setErrorMessage,
      fallbackError: "Failed to download Customer Receipt PDF.",
    });

  const { downloading: downloadingProof, handleDownload: handleDownloadProof } =
    useErpFileDownload<CustomerReceiptDetailDto>({
      downloader: (doc, filename) =>
        downloadCustomerReceiptPaymentProof(doc.id, filename),
      getFilename: (doc) => doc.receipt_number,
      onBeforeDownload: clearError,
      onError: detail.feedback.setErrorMessage,
      fallbackError: "Failed to download payment proof.",
    });

  return (
    <ErpSplitDetailShell
      backHref="/sales/receipts"
      backLabel="Back to Receipts"
      icon="sales"
      subNav={<SalesSubNav />}
      title={receipt ? receipt.receipt_number : "Customer Receipt"}
      statusBadge={
        receipt ? (
          <>
            <ErpStatusBadge tone={receiptTypeTone(receipt.receipt_type)}>
              {receiptTypeLabel(receipt.receipt_type)}
            </ErpStatusBadge>
            <ErpStatusBadge tone="mint">{receipt.status}</ErpStatusBadge>
          </>
        ) : undefined
      }
      subtitle={
        receipt
          ? `${receipt.customer_name ?? "Customer"} · Ref ${receipt.transfer_reference}`
          : undefined
      }
      headerActions={
        receipt ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="lg"
              disabled={downloadingPdf}
              className="gap-1.5"
              onClick={() => void handleDownloadPdf(receipt)}
            >
              <Download className="size-3.5" aria-hidden />
              <span>
                {downloadingPdf ? "Downloading..." : "Download Kwitansi PDF"}
              </span>
            </ErpButton>
            {receipt.has_payment_proof ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={downloadingProof}
                className="gap-1.5"
                onClick={() => void handleDownloadProof(receipt)}
              >
                <Download className="size-3.5" aria-hidden />
                <span>
                  {downloadingProof ? "Downloading..." : "Download Proof"}
                </span>
              </ErpButton>
            ) : null}
            {receipt.journal_entry_id ? (
              <ErpLinkButton
                href={`/finance/journals/${receipt.journal_entry_id}`}
                variant="secondary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
              >
                <Receipt className="size-3.5" aria-hidden />
                <span>{receipt.journal_number ?? "View GL Journal"}</span>
              </ErpLinkButton>
            ) : null}
            <ErpLinkButton
              href={`/sales/customers/${receipt.customer_id}`}
              variant="primary"
              size="sm"
              rounded="lg"
              className="gap-1.5"
            >
              <span>Customer Ledger</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </ErpLinkButton>
          </div>
        ) : null
      }
      loading={detail.loading}
      notFound={detail.notFound}
      notFoundMessage="The requested Customer Receipt could not be found."
      errorMessage={detail.feedback.errorMessage}
      onRetry={() => void detail.reload()}
      mainCanvas={receipt ? <CustomerReceiptMainCanvas receipt={receipt} /> : null}
      dossierRail={receipt ? <CustomerReceiptDossierRail receipt={receipt} /> : null}
    />
  );
}
