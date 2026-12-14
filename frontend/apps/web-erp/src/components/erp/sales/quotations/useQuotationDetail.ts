"use client";

import type { SalesQuotationDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelSalesQuotation,
  convertQuotationToSalesOrder,
  createSalesQuotationWhatsappLink,
  downloadSalesQuotationPdf,
  fetchSalesQuotationDetail,
  sendSalesQuotationEmail,
  updateSalesQuotation,
  type CreateSalesQuotationWhatsappLinkPayload,
  type SalesQuotationWhatsappLinkResult,
  type SendSalesQuotationEmailPayload,
} from "@/lib/workspace/workspaceClient";
import type { UpdateDraftQuotationPayload } from "./QuotationEditModal";

export function useQuotationDetail(quotationId: string) {
  const detail = useErpDocumentDetail<SalesQuotationDetailDto>({
    documentId: quotationId,
    fetcher: fetchSalesQuotationDetail,
    errorFallback: "Failed to load Sales Quotation details.",
  });

  const editTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const cancelTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const rejectTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const convertTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const printTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const emailTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const whatsappTarget = useOverlayTarget<SalesQuotationDetailDto>();
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const canMutate = canOperationalMutate(detail.context, "sales.create_order");
  const quotation = detail.data;

  const subtotal = useMemo(
    () =>
      quotation
        ? quotation.lines.reduce((sum, l) => sum + l.qty * l.unit_price, 0)
        : 0,
    [quotation],
  );
  const discountTotal = useMemo(
    () =>
      quotation
        ? quotation.lines.reduce((sum, l) => sum + (l.discount_amount ?? 0), 0)
        : 0,
    [quotation],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(quotation?.total_amount ?? 0, subtotal - discountTotal),
    [quotation?.total_amount, subtotal, discountTotal],
  );

  async function handleUpdateDraft(
    targetId: string,
    payload: UpdateDraftQuotationPayload,
  ): Promise<boolean> {
    return detail.runMutation(
      () => updateSalesQuotation(targetId, payload as unknown as Record<string, unknown>),
      {
        errorFallback: "Failed to update Sales Quotation draft.",
        onSuccess: async () => {
          editTarget.close();
          detail.feedback.setNotice("Sales Quotation draft updated.");
          await detail.reload();
        },
      },
    );
  }

  async function handleCancelDraft(targetId: string): Promise<boolean> {
    return detail.runMutation(() => cancelSalesQuotation(targetId), {
      errorFallback: "Failed to cancel Sales Quotation draft.",
      onSuccess: async (res) => {
        cancelTarget.close();
        detail.feedback.setNotice(
          `Draft Quotation ${res.data?.data.quotation_number ?? ""} cancelled.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleUpdateStatus(nextStatus: "SENT" | "ACCEPTED" | "REJECTED"): Promise<void> {
    if (!quotation) return;
    await detail.runMutation(
      () => updateSalesQuotation(quotation.id, { status: nextStatus }),
      {
        errorFallback: `Failed to mark quotation as ${nextStatus}.`,
        onSuccess: async () => {
          detail.feedback.setNotice(`Quotation ${quotation.quotation_number} marked as ${nextStatus}.`);
          await detail.reload();
        },
      },
    );
  }

  async function handleRejectQuotation(
    targetId: string,
    rejectionReason: string,
  ): Promise<boolean> {
    return detail.runMutation(
      () =>
        updateSalesQuotation(targetId, {
          status: "REJECTED",
          rejection_reason: rejectionReason,
        }),
      {
        errorFallback: "Failed to mark quotation as Rejected.",
        onSuccess: async () => {
          rejectTarget.close();
          detail.feedback.setNotice(
            `Quotation ${quotation?.quotation_number ?? ""} marked as Rejected.`,
          );
          await detail.reload();
        },
      },
    );
  }

  async function handleDownloadPdf(): Promise<void> {
    if (!quotation) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingPdf(true);
    try {
      const res = await downloadSalesQuotationPdf(
        quotation.id,
        `${quotation.quotation_number}.pdf`,
      );
      if (!res.ok) {
        detail.feedback.setErrorMessage(res.error ?? "Failed to download Sales Quotation PDF.");
      }
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleConvertToSo(): Promise<void> {
    const target = convertTarget.target;
    if (!target) return;
    await detail.runMutation(
      () => convertQuotationToSalesOrder(target.id, { payment_terms_type: "CREDIT" }),
      {
        errorFallback: "Failed to convert Quotation to Sales Order.",
        onSuccess: async (res) => {
          convertTarget.close();
          const soNum = res.data?.sales_order?.so_number;
          detail.feedback.setNotice(
            `Converted ${target.quotation_number} to Sales Order${soNum ? ` ${soNum}` : ""}.`,
          );
          await detail.reload();
        },
      },
    );
  }

  async function handleSendEmail(
    targetId: string,
    payload: SendSalesQuotationEmailPayload,
  ): Promise<boolean> {
    return detail.runMutation(() => sendSalesQuotationEmail(targetId, payload), {
      errorFallback: "Failed to send Sales Quotation email.",
      onSuccess: async (res) => {
        emailTarget.close();
        detail.feedback.setNotice(
          `Quotation emailed${res.data?.recipient_email ? ` to ${res.data.recipient_email}` : ""}.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleCreateWhatsappLink(
    targetId: string,
    payload: CreateSalesQuotationWhatsappLinkPayload,
  ): Promise<SalesQuotationWhatsappLinkResult | null> {
    let generated: SalesQuotationWhatsappLinkResult | null = null;
    await detail.runMutation(() => createSalesQuotationWhatsappLink(targetId, payload), {
      errorFallback: "Failed to create WhatsApp link.",
      onSuccess: async (res) => {
        generated = res.data ?? null;
        await detail.reload();
      },
    });
    return generated;
  }

  return {
    ...detail,
    quotation,
    canMutate,
    subtotal,
    discountTotal,
    taxAmount,
    downloadingPdf,
    editTarget,
    cancelTarget,
    rejectTarget,
    convertTarget,
    printTarget,
    emailTarget,
    whatsappTarget,
    handleUpdateDraft,
    handleCancelDraft,
    handleUpdateStatus,
    handleRejectQuotation,
    handleDownloadPdf,
    handleConvertToSo,
    handleSendEmail,
    handleCreateWhatsappLink,
  };
}
