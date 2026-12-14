"use client";

import type { PurchaseRfqDetailDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type {
  AwardPurchaseRfqPayload,
  RecordRfqVendorQuotePayload,
} from "@/lib/workspace/client/purchasing/rfqs";
import {
  awardPurchaseRfq,
  cancelPurchaseRfq,
  downloadPurchaseRfqPdf,
  fetchPurchaseRfqDetail,
  openPurchaseRfq,
  recordRfqVendorQuote,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";

export function useRfqDetail(rfqId: string) {
  const router = useRouter();
  const {
    context,
    data: rfq,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    runMutation,
  } = useErpDocumentDetail<PurchaseRfqDetailDto>({
    documentId: rfqId,
    fetcher: fetchPurchaseRfqDetail,
    errorFallback: "Failed to load Purchase RFQ details.",
  });

  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteSupplierId, setQuoteSupplierId] = useState<string | null>(null);
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardSupplierId, setAwardSupplierId] = useState<string | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const printTarget = useOverlayTarget<PurchaseRfqDetailDto>();

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<PurchaseRfqDetailDto>({
      downloader: (doc, filename) => downloadPurchaseRfqPdf(doc.id, filename),
      getFilename: (doc) => `${doc.rfq_number}.pdf`,
      onError: (msg) => feedback.setErrorMessage(msg),
      fallbackError: "Failed to download Purchase RFQ PDF.",
    });

  function openQuoteModal(supplierId?: string) {
    setModalError(null);
    setQuoteSupplierId(supplierId ?? null);
    setQuoteModalOpen(true);
  }

  function openAwardModal(supplierId?: string) {
    setModalError(null);
    setAwardSupplierId(supplierId ?? null);
    setAwardModalOpen(true);
  }

  async function handleOpenRfq() {
    if (!rfq) return;
    await runMutation(() => openPurchaseRfq(rfq.id), {
      errorFallback: "Failed to open RFQ for vendor quotes.",
      onSuccess: async () => {
        feedback.setNotice(`RFQ ${rfq.rfq_number} is now OPEN for quotes.`);
        await reload();
      },
    });
  }

  async function handleRecordQuote(
    targetRfqId: string,
    payload: RecordRfqVendorQuotePayload,
  ): Promise<boolean> {
    return runMutation(() => recordRfqVendorQuote(targetRfqId, payload), {
      errorFallback: "Failed to record vendor quotation.",
      onSuccess: async () => {
        setQuoteModalOpen(false);
        feedback.setNotice("Vendor quotation recorded.");
        await reload();
      },
    });
  }

  async function handleAward(
    targetRfqId: string,
    payload: AwardPurchaseRfqPayload,
  ) {
    await runMutation(() => awardPurchaseRfq(targetRfqId, payload), {
      errorFallback: "Failed to award RFQ.",
      onSuccess: async (res) => {
        setAwardModalOpen(false);
        const poId = res.data?.purchase_order?.id;
        if (poId) {
          router.push(`/purchasing/orders/${poId}`);
        } else {
          await reload();
        }
      },
    });
  }

  async function handleConfirmCancel() {
    if (!rfq) return;
    await runMutation(() => cancelPurchaseRfq(rfq.id), {
      errorFallback: "Failed to cancel RFQ.",
      onSuccess: async () => {
        setCancelConfirmOpen(false);
        feedback.setNotice(`RFQ ${rfq.rfq_number} cancelled.`);
        await reload();
      },
    });
  }

  return {
    rfq,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    canMutate,
    downloadingPdf,
    handleDownloadPdf,
    printTarget,
    quoteModalOpen,
    setQuoteModalOpen,
    quoteSupplierId,
    openQuoteModal,
    awardModalOpen,
    setAwardModalOpen,
    awardSupplierId,
    openAwardModal,
    cancelConfirmOpen,
    setCancelConfirmOpen,
    handleOpenRfq,
    handleRecordQuote,
    handleAward,
    handleConfirmCancel,
  };
}
