"use client";

import type { SalesInvoiceDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  allocateInvoiceNsfp,
  applyCustomerCreditToInvoice,
  cancelSalesInvoice,
  downloadSalesInvoicePdf,
  extractApiErrorMessage,
  fetchSalesInvoiceDetail,
  issueSalesInvoice,
} from "@/lib/workspace/workspaceClient";
import { useSalesInvoiceArVerification } from "./useSalesInvoiceArVerification";

export function useSalesInvoiceDetail(invoiceId: string) {
  const detail = useErpDocumentDetail<SalesInvoiceDetailDto>({
    documentId: invoiceId,
    fetcher: fetchSalesInvoiceDetail,
    errorFallback: "Failed to load Sales Invoice details.",
  });

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [applyCreditModalOpen, setApplyCreditModalOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const printTarget = useOverlayTarget<SalesInvoiceDetailDto>();
  const invoice = detail.data;

  const canCreateInvoice = canOperationalMutate(detail.context, "sales.create_invoice");
  const canVerifyAr = canOperationalMutate(detail.context, "sales.verify_ar");
  const canCreateCreditNote = canOperationalMutate(detail.context, "sales.create_order");

  const isDraft = invoice?.status === "DRAFT";
  const isSelfMaker = Boolean(
    invoice?.created_by &&
      detail.context?.user.id &&
      invoice.created_by === detail.context.user.id,
  );
  const isVerifiable = Boolean(
    invoice &&
      (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") &&
      invoice.remaining_balance > 0.01,
  );

  const arVerification = useSalesInvoiceArVerification({
    invoice,
    isVerifiable,
    isSelfMaker,
    detail,
  });

  const subtotal = useMemo(
    () =>
      invoice ? invoice.lines.reduce((sum, l) => sum + l.qty * l.unit_price, 0) : 0,
    [invoice],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(invoice?.total_amount ?? 0, subtotal),
    [invoice?.total_amount, subtotal],
  );

  async function handleIssueInvoice(): Promise<void> {
    if (!invoice) return;
    await detail.runMutation(() => issueSalesInvoice(invoice.id), {
      errorTarget: "feedback",
      errorFallback: "Failed to issue draft Sales Invoice.",
      onSuccess: async () => {
        detail.feedback.setNotice(
          `Sales Invoice ${invoice.invoice_number} issued and Accounts Receivable (1120) posted.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleAllocateNsfp(): Promise<void> {
    if (!invoice) return;
    await detail.runMutation(() => allocateInvoiceNsfp(invoice.id), {
      errorTarget: "feedback",
      errorFallback: "Failed to allocate NSFP to invoice.",
      onSuccess: async (res) => {
        const no = res.data?.data.tax_invoice_no ?? "NSFP";
        detail.feedback.setNotice(`Faktur Pajak ${no} allocated sequentially.`);
        await detail.reload();
      },
    });
  }

  function openCancelModal(): void {
    setCancelError(null);
    setCancelModalOpen(true);
  }

  function closeCancelModal(): void {
    setCancelError(null);
    setCancelModalOpen(false);
  }

  async function handleCancelInvoice(targetInvoiceId: string): Promise<boolean> {
    setCancelError(null);
    return detail.runMutation(() => cancelSalesInvoice(targetInvoiceId), {
      errorFallback: "Failed to cancel draft Sales Invoice.",
      onError: (data) => {
        setCancelError(extractApiErrorMessage(data, "Failed to cancel draft Sales Invoice."));
      },
      onSuccess: async () => {
        setCancelModalOpen(false);
        detail.feedback.setNotice(
          `Draft ${invoice?.invoice_number ?? "Sales Invoice"} cancelled (VOIDED).`,
        );
        await detail.reload();
      },
    });
  }

  async function handleApplyCredit(payload: {
    invoiceId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }): Promise<boolean> {
    return detail.runMutation(
      () =>
        applyCustomerCreditToInvoice(payload.invoiceId, {
          branch_id: payload.branchId,
          amount: payload.amount,
          application_date: payload.applicationDate,
          notes: payload.notes,
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to apply customer credit to invoice.",
        onSuccess: async () => {
          setApplyCreditModalOpen(false);
          detail.feedback.setNotice("Customer credit (2115) applied to Sales Invoice.");
          await detail.reload();
        },
      },
    );
  }

  async function handleDownloadPdf(): Promise<void> {
    if (!invoice) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingPdf(true);
    try {
      const res = await downloadSalesInvoicePdf(invoice.id, `${invoice.invoice_number}.pdf`);
      if (!res.ok) {
        detail.feedback.setErrorMessage(res.error ?? "Failed to download Sales Invoice PDF.");
      }
    } finally {
      setDownloadingPdf(false);
    }
  }

  return {
    ...detail,
    invoice,
    ...arVerification,
    downloadingPdf,
    printTarget,
    cancelModalOpen,
    cancelError,
    applyCreditModalOpen,
    setApplyCreditModalOpen,
    canCreateInvoice,
    canVerifyAr,
    canCreateCreditNote,
    isDraft,
    isSelfMaker,
    isVerifiable,
    subtotal,
    taxAmount,
    handleIssueInvoice,
    handleAllocateNsfp,
    handleApplyCredit,
    handleDownloadPdf,
    openCancelModal,
    closeCancelModal,
    handleCancelInvoice,
  };
}
