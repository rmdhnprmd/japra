"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ApiResponse } from "@/lib/apiClient";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

export type ErpDraftSubmitMode<TAction extends string = "submit"> = "draft" | TAction;

interface DraftAndActionOptions<TCreated, TFollowUp = unknown> {
  listHref: string;
  createFallbackError: string;
  createDocument: () => Promise<ApiResponse<{ data: TCreated }>>;
  submitDocument: (created: TCreated) => Promise<ApiResponse<TFollowUp>>;
  getDocumentNumber: (created: TCreated) => string;
  resolveActionRedirect?: (created: TCreated, actionRes: ApiResponse<TFollowUp>) => string;
}

/**
 * Shared two-phase create/submit workflow helper for draftable ERP documents
 * across Purchasing (PO & Supplier Bill) and Sales (Quotation, Sales Order & Credit Note).
 */
export function useErpDraftSubmit<TAction extends string = "submit">(
  feedback: ErpFeedbackHandle,
  defaultMode: ErpDraftSubmitMode<TAction> = "draft",
) {
  const router = useRouter();
  const [submittingMode, setSubmittingMode] = useState<ErpDraftSubmitMode<TAction> | null>(null);
  const submitModeRef = useRef<ErpDraftSubmitMode<TAction>>(defaultMode);

  function setSubmitMode(mode: ErpDraftSubmitMode<TAction>) {
    submitModeRef.current = mode;
  }

  async function executeDraftOrSubmit<TCreated, TFollowUp = unknown>(
    options: DraftAndActionOptions<TCreated, TFollowUp>,
  ) {
    const mode = submitModeRef.current;
    setSubmittingMode(mode);

    try {
      const createRes = await options.createDocument();
      if (!createRes.ok || !createRes.data?.data) {
        feedback.handleApiError(createRes.data, options.createFallbackError);
        return;
      }

      const created = createRes.data.data;
      const docNo = encodeURIComponent(options.getDocumentNumber(created));

      if (mode !== "draft") {
        const submitRes = await options.submitDocument(created);
        if (options.resolveActionRedirect) {
          router.push(options.resolveActionRedirect(created, submitRes));
          return;
        }
        const targetMode = submitRes.ok ? "submitted" : "submit_failed";
        router.push(`${options.listHref}?created=${docNo}&mode=${targetMode}`);
        return;
      }

      router.push(`${options.listHref}?created=${docNo}&mode=draft`);
    } finally {
      setSubmittingMode(null);
    }
  }

  return {
    submittingMode,
    setSubmitMode,
    executeDraftOrSubmit,
  };
}
