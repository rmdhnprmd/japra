"use client";

import type { TaxAmendmentDetailDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import type { TaxAmendmentType } from "@/components/erp/finance/periods-claims/taxAmendmentFormUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  deleteTaxAmendment,
  fetchTaxAmendmentDetail,
  fileTaxAmendment,
  updateTaxAmendment,
} from "@/lib/workspace/workspaceClient";

export function useTaxAmendmentDetail(recordId: string) {
  const router = useRouter();
  const detail = useErpDocumentDetail<TaxAmendmentDetailDto>({
    documentId: recordId,
    fetcher: fetchTaxAmendmentDetail,
    errorFallback: "Failed to load Tax Amendment details.",
  });

  const canFile = canOperationalMutate(
    detail.context,
    "finance.reconcile_bank",
    "finance.journal_create",
  );

  async function handleFile(bpeNumber: string, notes?: string) {
    await detail.runMutation(() => fileTaxAmendment(recordId, { bpe_number: bpeNumber, notes }), {
      errorFallback: "Failed to record BPE filing.",
      successNotice: "Tax Amendment marked as filed with BPE receipt.",
      onSuccess: detail.reload,
    });
  }

  async function handleUpdateDraft(payload: {
    original_period_ym: string;
    amended_period_ym: string;
    tax_type: TaxAmendmentType;
    dpp_amount: number;
    tax_amount: number;
    notes?: string | null;
  }): Promise<boolean> {
    return detail.runMutation(() => updateTaxAmendment(recordId, payload), {
      errorFallback: "Failed to update Tax Amendment draft.",
      successNotice: "Tax Amendment draft updated.",
      onSuccess: detail.reload,
    });
  }

  async function handleDeleteDraft(): Promise<boolean> {
    return detail.runMutation(() => deleteTaxAmendment(recordId), {
      errorFallback: "Failed to delete Tax Amendment draft.",
      onSuccess: async () => {
        router.push("/finance/periods?tab=SPT");
      },
    });
  }

  return {
    ...detail,
    canFile,
    handleFile,
    handleUpdateDraft,
    handleDeleteDraft,
  };
}
