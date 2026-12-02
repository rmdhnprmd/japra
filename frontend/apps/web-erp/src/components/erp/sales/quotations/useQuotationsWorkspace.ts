"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  convertQuotationToSalesOrder,
  createSalesQuotationWhatsappLink,
  fetchSalesQuotations,
  sendSalesQuotationEmail,
  updateSalesQuotation,
  type CreateSalesQuotationWhatsappLinkPayload,
  type SalesQuotationWhatsappLinkResult,
  type SendSalesQuotationEmailPayload,
} from "@/lib/workspace/workspaceClient";
import {
  buildQuotationRedirectBanner,
  matchesQuotationSearch,
  QUOTATION_REDIRECT_KEYS,
  QUOTATION_STATUS_LABELS,
  resolveQuotationCleanHref,
  type QuotationStatusFilter,
} from "./quotationsWorkspaceUtils";

export { QUOTATION_STATUS_LABELS, type QuotationStatusFilter };

/**
 * Coordinates data loading, filtering, modal state, and mutations for the Sales Quotations workspace.
 */
export function useQuotationsWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    executeMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildQuotationRedirectBanner,
      keysToStrip: QUOTATION_REDIRECT_KEYS,
      resolveCleanHref: resolveQuotationCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const printTarget = useOverlayTarget<SalesQuotationDto>();
  const editTarget = useOverlayTarget<SalesQuotationDto>();
  const emailTarget = useOverlayTarget<SalesQuotationDto>();
  const whatsappTarget = useOverlayTarget<SalesQuotationDto>();

  const [quotations, setQuotations] = useState<SalesQuotationDto[]>([]);

  const filter = useErpListFilter(quotations, QUOTATION_STATUS_LABELS, matchesQuotationSearch);

  const canMutate = canOperationalMutate(context, "sales.create_order");
  const tenantName =
    context?.tenant?.legal_name || context?.tenant?.display_name || "JapraERP";

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const sqRes = await fetchSalesQuotations(branchParam);
      if (!isCurrent()) return;
      if (sqRes.ok && sqRes.data) setQuotations(sqRes.data.data);
      else handleApiError(sqRes.data, "Failed to load quotations.");
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleUpdateDraft(
    quotationId: string,
    payload: {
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
    },
  ): Promise<boolean> {
    return runMutation(() => updateSalesQuotation(quotationId, payload), {
      errorFallback: "Failed to update draft quotation.",
      onSuccess: async (res) => {
        editTarget.close();
        feedback.setNotice(
          `Draft Quotation ${res.data?.data.quotation_number ?? ""} updated.`,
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

  async function handleConvert(quotationId: string) {
    await runMutation(
      () => convertQuotationToSalesOrder(quotationId, { payment_terms_type: "CREDIT" }),
      {
        errorFallback: "Failed to convert quotation to Sales Order.",
        errorTarget: "feedback",
        onSuccess: async (res) => {
          feedback.setNotice(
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
        emailTarget.close();
        feedback.setNotice(`Sales Quotation PDF sent to ${recipient}.`);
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
          feedback.setNotice(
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
    feedback,
    redirectBanner,
    filter,
    loading,
    submitting,
    canMutate,
    tenantName,
    modalError,
    setModalError,
    printTarget,
    editTarget,
    emailTarget,
    whatsappTarget,
    handleUpdateDraft,
    handleStatusTransition,
    handleConvert,
    handleSendEmail,
    handleCreateWhatsappLink,
  };
}
