"use client";

import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelSalesQuotation,
  convertQuotationToSalesOrder,
  createSalesQuotationWhatsappLink,
  sendSalesQuotationEmail,
  updateSalesQuotation,
  type CreateSalesQuotationWhatsappLinkPayload,
  type SalesQuotationWhatsappLinkResult,
  type SendSalesQuotationEmailPayload,
} from "@/lib/workspace/workspaceClient";

type WorkspaceBootstrap = ReturnType<typeof useErpWorkspaceWithRedirect>;

export type UpdateQuotationDraftPayload = {
  valid_until: string;
  notes: string | null;
  lines: Array<{
    product_id: string;
    uom_name?: string;
    qty: number;
    unit_price: number;
    discount_amount?: number;
    tax_rate?: number;
  }>;
};

interface UseQuotationWorkspaceMutationsParams {
  runMutation: WorkspaceBootstrap["runMutation"];
  executeMutation: WorkspaceBootstrap["executeMutation"];
  setNotice: WorkspaceBootstrap["feedback"]["setNotice"];
  closeEdit: () => void;
  closeCancel: () => void;
  closeReject: () => void;
  closeEmail: () => void;
  reload: () => Promise<void>;
}

/**
 * Provides mutation handlers (draft edit, cancel, transitions, reject, convert, email, WhatsApp) for the Sales Quotations workspace.
 */
export function useQuotationWorkspaceMutations({
  runMutation,
  executeMutation,
  setNotice,
  closeEdit,
  closeCancel,
  closeReject,
  closeEmail,
  reload,
}: UseQuotationWorkspaceMutationsParams) {
  async function handleUpdateDraft(
    quotationId: string,
    payload: UpdateQuotationDraftPayload,
  ): Promise<boolean> {
    return runMutation(() => updateSalesQuotation(quotationId, payload), {
      errorFallback: "Failed to update draft quotation.",
      onSuccess: async (res) => {
        closeEdit();
        setNotice(
          `Draft Quotation ${res.data?.data.quotation_number ?? ""} updated.`,
        );
        await reload();
      },
    });
  }

  async function handleCancelDraft(quotationId: string): Promise<boolean> {
    return runMutation(() => cancelSalesQuotation(quotationId), {
      errorFallback: "Failed to cancel draft quotation.",
      onSuccess: async (res) => {
        closeCancel();
        setNotice(
          `Draft Quotation ${res.data?.data.quotation_number ?? ""} cancelled.`,
        );
        await reload();
      },
    });
  }

  async function handleStatusTransition(
    quotationId: string,
    status: "SENT" | "ACCEPTED" | "REJECTED",
  ) {
    await runMutation(() => updateSalesQuotation(quotationId, { status }), {
      errorFallback: "Failed to update quotation status.",
      errorTarget: "feedback",
      successNotice: `Quotation updated to ${status}.`,
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleRejectQuotation(
    quotationId: string,
    rejectionReason: string,
  ): Promise<boolean> {
    return runMutation(
      () =>
        updateSalesQuotation(quotationId, {
          status: "REJECTED",
          rejection_reason: rejectionReason,
        }),
      {
        errorFallback: "Failed to reject quotation.",
        onSuccess: async (res) => {
          closeReject();
          setNotice(
            `Quotation ${res.data?.data.quotation_number ?? ""} marked as Rejected.`,
          );
          await reload();
        },
      },
    );
  }

  async function handleConvert(quotationId: string) {
    await runMutation(
      () => convertQuotationToSalesOrder(quotationId, { payment_terms_type: "CREDIT" }),
      {
        errorFallback: "Failed to convert quotation to Sales Order.",
        errorTarget: "feedback",
        onSuccess: async (res) => {
          setNotice(
            `Converted to Sales Order ${res.data?.sales_order.so_number ?? ""}.`,
          );
          await reload();
        },
      },
    );
  }

  async function handleSendEmail(
    quotationId: string,
    payload: SendSalesQuotationEmailPayload,
  ): Promise<boolean> {
    return runMutation(() => sendSalesQuotationEmail(quotationId, payload), {
      errorFallback: "Failed to send Sales Quotation email.",
      onSuccess: async (res) => {
        const recipient = res.data?.recipient_email ?? payload.recipient_email ?? "customer";
        closeEmail();
        setNotice(`Sales Quotation PDF sent to ${recipient}.`);
        await reload();
      },
    });
  }

  async function handleCreateWhatsappLink(
    quotationId: string,
    payload: CreateSalesQuotationWhatsappLinkPayload,
  ): Promise<SalesQuotationWhatsappLinkResult | null> {
    const res = await executeMutation(
      () => createSalesQuotationWhatsappLink(quotationId, payload),
      {
        errorFallback: "Failed to generate the WhatsApp PDF link.",
        onSuccess: async (okRes) => {
          setNotice(
            okRes.data?.recipient_phone
              ? `Signed PDF link ready to share on WhatsApp (${okRes.data.recipient_phone}).`
              : "Signed Quotation PDF link created and ready to share.",
          );
          await reload();
        },
      },
    );
    return res?.data ?? null;
  }

  return {
    handleUpdateDraft,
    handleCancelDraft,
    handleStatusTransition,
    handleRejectQuotation,
    handleConvert,
    handleSendEmail,
    handleCreateWhatsappLink,
  };
}
