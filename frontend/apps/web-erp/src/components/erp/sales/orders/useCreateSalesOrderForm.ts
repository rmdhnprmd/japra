"use client";

import { useState, type FormEvent } from "react";
import type { SalesOrderPaymentTerms } from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import { extractApiErrorCode } from "@/components/erp/sales/shared/salesDocumentUtils";
import { serializeDraftSalesOrderLines } from "@/components/erp/sales/shared/salesLineUtils";
import { useSalesDocumentDraft } from "@/components/erp/sales/shared/useSalesDocumentDraft";
import { createSalesOrder, submitSalesOrder } from "@/lib/workspace/workspaceClient";

export function useCreateSalesOrderForm() {
  const draft = useSalesDocumentDraft<"submit">("draft");

  const [paymentTermsType, setPaymentTermsType] = useState<SalesOrderPaymentTerms>("CREDIT");
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);

  const hasLineDiscount = draft.totals.discount > 0;
  const effectiveSpecialDiscount = hasSpecialDiscount || hasLineDiscount;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    draft.feedback.clearFeedback();

    if (!draft.validateBaseDraft("Sales Order")) return;

    await draft.executeDraftOrSubmit({
      listHref: "/sales/orders",
      createFallbackError: "Failed to create Sales Order draft.",
      createDocument: () =>
        createSalesOrder({
          branch_id: draft.branchScope.effectiveBranchId,
          customer_id: draft.customerId,
          payment_terms_type: paymentTermsType,
          has_special_discount: effectiveSpecialDiscount,
          currency_code: draft.currencyCode,
          exchange_rate:
            draft.currencyCode === "IDR" ? 1 : Number(draft.exchangeRate) || 1,
          notes: draft.notes.trim() || undefined,
          lines: serializeDraftSalesOrderLines(draft.lines),
        }),
      submitDocument: (createdOrder) =>
        submitSalesOrder(createdOrder.id, { escalate_credit_override: false }),
      getDocumentNumber: (createdOrder) => createdOrder.so_number,
      resolveActionRedirect: (createdOrder, submitRes) => {
        const orderNo = encodeURIComponent(createdOrder.so_number);
        if (submitRes.ok && submitRes.data) {
          const resultMode = submitRes.data.approval_item_id
            ? "pending_approval"
            : "confirmed";
          return `/sales/orders?created=${orderNo}&mode=${resultMode}`;
        }

        if (extractApiErrorCode(submitRes.data) === "CREDIT_LIMIT_EXCEEDED") {
          return `/sales/orders?created=${orderNo}&mode=credit_exceeded&so_id=${encodeURIComponent(createdOrder.id)}`;
        }

        return `/sales/orders?created=${orderNo}&mode=submit_failed`;
      },
    });
  }

  return {
    ...draft,
    paymentTermsType,
    setPaymentTermsType,
    hasSpecialDiscount,
    setHasSpecialDiscount,
    hasLineDiscount,
    effectiveSpecialDiscount,
    handleSubmit,
  };
}
