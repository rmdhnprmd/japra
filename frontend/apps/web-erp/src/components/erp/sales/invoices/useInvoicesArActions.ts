"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { useState } from "react";
import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import * as workspaceClient from "@/lib/workspace/workspaceClient";

type WorkspaceState = ReturnType<typeof useErpWorkspaceWithRedirect>;

type UseInvoicesArActionsParams = {
  feedback: WorkspaceState["feedback"];
  runMutation: WorkspaceState["runMutation"];
  reload: () => Promise<void>;
};

/**
 * Handles Sales Invoice lifecycle mutations, AR settlement/escalation actions, cancel modal state, and PDF downloads.
 */
export function useInvoicesArActions({
  feedback,
  runMutation,
  reload,
}: UseInvoicesArActionsParams) {
  const cancelTarget = useOverlayTarget<SalesInvoiceDto>();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function handleIssueInvoice(inv: SalesInvoiceDto) {
    await runMutation(() => workspaceClient.issueSalesInvoice(inv.id), {
      errorFallback: "Failed to issue draft Sales Invoice.",
      successNotice: `Sales Invoice ${inv.invoice_number} issued and Accounts Receivable (1120) posted.`,
      onSuccess: async () => {
        await reload();
      },
    });
  }

  function openCancelModal(inv: SalesInvoiceDto) {
    setCancelError(null);
    cancelTarget.openWith(inv);
  }

  function closeCancelModal() {
    setCancelError(null);
    cancelTarget.close();
  }

  async function handleCancelInvoice(invoiceId: string): Promise<boolean> {
    const targetNumber = cancelTarget.target?.invoice_number ?? "Sales Invoice";
    setCancelError(null);
    return runMutation(() => workspaceClient.cancelSalesInvoice(invoiceId), {
      errorFallback: "Failed to cancel draft Sales Invoice.",
      successNotice: `Draft ${targetNumber} cancelled (VOIDED).`,
      onError: (data) => {
        setCancelError(
          workspaceClient.extractApiErrorMessage(data, "Failed to cancel draft Sales Invoice."),
        );
      },
      onSuccess: async () => {
        cancelTarget.close();
        await reload();
      },
    });
  }

  async function handleVerifyAr(
    invoiceId: string,
    payload: {
      amount?: number;
      cash_bank_account_id: string;
      transfer_reference: string;
      allow_overpayment?: boolean;
      payment_proof?: File | null;
    },
  ) {
    return runMutation(() => workspaceClient.verifyInvoiceAr(invoiceId, payload), {
      errorFallback: "Failed to verify AR settlement.",
      successNotice: "AR settlement verified and Cash/Bank journal posted.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleRequestFallback(
    inv: SalesInvoiceDto,
    fallbackPayload: {
      amount?: number;
      cash_bank_account_id?: string;
      transfer_reference: string;
      allow_overpayment?: boolean;
      payment_proof?: File | null;
    },
  ) {
    await runMutation(
      () =>
        workspaceClient.requestArVerification(inv.id, {
          amount: fallbackPayload.amount ?? inv.remaining_balance,
          ...fallbackPayload,
        }),
      {
        errorFallback: "Failed to escalate AR verification.",
        successNotice: "AR Verification escalated to Tenant Admin Approval Inbox.",
        onSuccess: async () => {
          await reload();
        },
      },
    );
  }

  async function handleDownloadPdf(inv: SalesInvoiceDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(inv.id);
    try {
      const res = await workspaceClient.downloadSalesInvoicePdf(inv.id, `${inv.invoice_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download the Sales Invoice PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    cancelTarget,
    cancelError,
    downloadingId,
    handleIssueInvoice,
    openCancelModal,
    closeCancelModal,
    handleCancelInvoice,
    handleVerifyAr,
    handleRequestFallback,
    handleDownloadPdf,
  };
}
