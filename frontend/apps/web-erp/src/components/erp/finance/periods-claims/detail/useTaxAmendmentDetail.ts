"use client";

import type { TaxAmendmentDetailDto } from "@japra/api-contract";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchTaxAmendmentDetail,
  fileTaxAmendment,
} from "@/lib/workspace/workspaceClient";

export function useTaxAmendmentDetail(recordId: string) {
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

  return {
    ...detail,
    canFile,
    handleFile,
  };
}
