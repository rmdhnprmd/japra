"use client";

import type { ApPaymentDetailDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  downloadApPaymentPdf,
  downloadApPaymentProof,
  fetchApPaymentDetail,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";

export function useApPaymentDetail(paymentId: string) {
  const fetcher = useCallback(
    (id: string) => fetchApPaymentDetail(id),
    [],
  );

  const detail = useErpDocumentDetail<ApPaymentDetailDto>({
    documentId: paymentId,
    fetcher,
    errorFallback: "Failed to load AP Payment details.",
  });

  const { feedback, data: payment } = detail;
  const printTarget = useOverlayTarget<ApPaymentDetailDto>();
  const [downloadingProof, setDownloadingProof] = useState(false);

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<ApPaymentDetailDto>({
      downloader: (doc, filename) => downloadApPaymentPdf(doc.id, filename),
      getFilename: (doc) => `${doc.payment_number}.pdf`,
      onError: (msg) => feedback.setErrorMessage(msg),
      fallbackError: "Failed to download AP Payment PDF.",
    });

  async function handleDownloadProof() {
    if (!payment) return;
    setDownloadingProof(true);
    try {
      const res = await downloadApPaymentProof(
        payment.id,
        `${payment.payment_number}-proof`,
      );
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download payment proof.");
      }
    } finally {
      setDownloadingProof(false);
    }
  }

  return {
    ...detail,
    payment,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    downloadingProof,
    handleDownloadProof,
  };
}
