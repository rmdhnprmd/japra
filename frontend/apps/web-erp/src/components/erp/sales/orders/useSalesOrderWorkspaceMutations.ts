"use client";

import type { Dispatch, SetStateAction } from "react";
import { extractApiErrorCode } from "@/components/erp/sales/shared/salesDocumentUtils";
import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelSalesOrder,
  submitSalesOrder,
  updateSalesOrder,
} from "@/lib/workspace/workspaceClient";

type WorkspaceRedirect = ReturnType<typeof useErpWorkspaceWithRedirect>;

export type UpdateSalesOrderDraftPayload = {
  payment_terms_type: "CASH" | "CREDIT";
  has_special_discount: boolean;
  notes: string | null;
  lines: Array<{
    product_id: string;
    uom_name?: string;
    ordered_qty: number;
    unit_price: number;
    discount_amount?: number;
    tax_rate?: number;
  }>;
};

export interface UseSalesOrderWorkspaceMutationsParams {
  feedback: WorkspaceRedirect["feedback"];
  runMutation: WorkspaceRedirect["runMutation"];
  clearRedirectBanner: WorkspaceRedirect["clearRedirectBanner"];
  reload: () => Promise<void>;
  closeEditTarget: () => void;
  closeCancelTarget: () => void;
  overridePendingSoId: string | null;
  setOverridePendingSoId: Dispatch<SetStateAction<string | null>>;
}

/**
 * Encapsulates draft update, cancellation, and submission/override mutations
 * for the Sales Orders workspace.
 */
export function useSalesOrderWorkspaceMutations({
  feedback,
  runMutation,
  clearRedirectBanner,
  reload,
  closeEditTarget,
  closeCancelTarget,
  overridePendingSoId,
  setOverridePendingSoId,
}: UseSalesOrderWorkspaceMutationsParams) {
  async function handleUpdateDraft(
    soId: string,
    payload: UpdateSalesOrderDraftPayload,
  ): Promise<boolean> {
    clearRedirectBanner();
    return runMutation(() => updateSalesOrder(soId, payload), {
      errorFallback: "Failed to update draft Sales Order.",
      onSuccess: async (res) => {
        closeEditTarget();
        feedback.setNotice(
          `Draft Sales Order ${res.data?.data.so_number ?? ""} updated.`,
        );
        await reload();
      },
    });
  }

  async function handleCancelDraft(soId: string): Promise<boolean> {
    clearRedirectBanner();
    return runMutation(() => cancelSalesOrder(soId), {
      errorFallback: "Failed to cancel draft Sales Order.",
      onSuccess: async (res) => {
        closeCancelTarget();
        if (overridePendingSoId === soId) {
          setOverridePendingSoId(null);
        }
        feedback.setNotice(
          `Draft Sales Order ${res.data?.data.so_number ?? ""} cancelled.`,
        );
        await reload();
      },
    });
  }

  async function handleSubmitOrder(soId: string, escalateOverride = false) {
    clearRedirectBanner();
    await runMutation(
      () => submitSalesOrder(soId, { escalate_credit_override: escalateOverride }),
      {
        errorFallback: "Failed to submit Sales Order.",
        errorTarget: "feedback",
        onError: (res) => {
          if (extractApiErrorCode(res.data) === "CREDIT_LIMIT_EXCEEDED") {
            setOverridePendingSoId(soId);
          }
        },
        onSuccess: async (res) => {
          setOverridePendingSoId(null);
          feedback.setNotice(
            res.data?.approval_item_id
              ? "Sales Order submitted to Approval Inbox and committed stock reserved."
              : "Cash Sales Order confirmed immediately and stock committed.",
          );
          await reload();
        },
      },
    );
  }

  return {
    handleUpdateDraft,
    handleCancelDraft,
    handleSubmitOrder,
  };
}
