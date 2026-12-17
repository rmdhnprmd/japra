"use client";

import { useState, type FormEvent } from "react";
import { serializeDraftQuotationLines } from "@/components/erp/sales/shared/salesLineUtils";
import { useSalesDocumentDraft } from "@/components/erp/sales/shared/useSalesDocumentDraft";
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import {
  createSalesQuotation,
  updateSalesQuotation,
} from "@/lib/workspace/workspaceClient";

function defaultValidUntilDate(timezone?: string | null): string {
  return formatIsoDateInTimezone(new Date(Date.now() + 7 * 86_400_000), timezone);
}

export function useCreateQuotationForm() {
  const draft = useSalesDocumentDraft<"send">("draft");
  const workspaceTimezone = draft.branchScope.context
    ? resolveScopeMeta(
        draft.branchScope.context,
        draft.branchScope.effectiveBranchId || draft.branchScope.selectedScope,
      ).timezone
    : "Asia/Jakarta";
  const [validUntil, setValidUntil] = useState(() =>
    defaultValidUntilDate(workspaceTimezone),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    draft.feedback.clearFeedback();

    if (!draft.validateBaseDraft("quotation")) return;
    if (!validUntil) {
      draft.feedback.setErrorMessage("Specify a validity date.");
      return;
    }

    await draft.executeDraftOrSubmit({
      listHref: "/sales/quotations",
      createFallbackError: "Failed to create draft quotation.",
      createDocument: () =>
        createSalesQuotation({
          branch_id: draft.branchScope.effectiveBranchId,
          customer_id: draft.customerId,
          valid_until: validUntil,
          currency_code: draft.currencyCode,
          exchange_rate:
            draft.currencyCode === "IDR" ? 1 : Number(draft.exchangeRate) || 1,
          notes: draft.notes.trim() || undefined,
          lines: serializeDraftQuotationLines(draft.lines),
        }),
      submitDocument: (createdQuotation) =>
        updateSalesQuotation(createdQuotation.id, { status: "SENT" }),
      getDocumentNumber: (createdQuotation) => createdQuotation.quotation_number,
      resolveActionRedirect: (createdQuotation, sendRes) => {
        const targetMode = sendRes.ok ? "sent" : "send_failed";
        return `/sales/quotations?created=${encodeURIComponent(createdQuotation.quotation_number)}&mode=${targetMode}`;
      },
    });
  }

  return {
    ...draft,
    validUntil,
    setValidUntil,
    handleSubmit,
  };
}
