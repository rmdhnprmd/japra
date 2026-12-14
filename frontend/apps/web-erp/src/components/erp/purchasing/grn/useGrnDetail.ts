"use client";

import type { GrnDetailDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadGrnPdf,
  fetchGrnDetail,
  reverseGrn,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import type { GrnDetailTotals } from "./GrnDetailContent";

export function useGrnDetail(grnId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = useErpMutation(feedback, { errorTarget: "local" });

  const [grn, setGrn] = useState<GrnDetailDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const reverseTarget = useOverlayTarget<GrnDetailDto>();
  const printTarget = useOverlayTarget<GrnDetailDto>();

  const canMutate = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );
  const canCreateBill = canOperationalMutate(context, "purchasing.create_po");

  const { downloadingPdf, handleDownloadPdf } = usePurchasingPdfDownload<GrnDetailDto>({
    downloader: (doc, filename) => downloadGrnPdf(doc.id, filename),
    getFilename: (doc) => `${doc.grn_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Goods Received Note PDF.",
  });

  const loadGrn = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchGrnDetail(grnId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setGrn(res.data.data);
      } else if (res.status === 404) {
        setGrn(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Goods Received Note details.");
      }
    },
    [grnId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadGrn);

  const handleReverse = useCallback(
    async (targetGrnId: string, reason: string): Promise<boolean> => {
      return runMutation(() => reverseGrn(targetGrnId, { reason }), {
        errorFallback: "Failed to reverse GRN.",
        onSuccess: async (res) => {
          const jeNo = res.data?.reversal_journal_number;
          reverseTarget.close();
          feedback.setNotice(
            `GRN ${grn?.grn_number ?? ""} reversed${jeNo ? ` (Reversal Journal: ${jeNo})` : ""}.`,
          );
          await reload();
        },
      });
    },
    [feedback, grn?.grn_number, reload, reverseTarget, runMutation],
  );

  const isReversed = grn?.status === "REVERSED";

  const totals = useMemo<GrnDetailTotals>(() => {
    if (!grn) return { received: 0, damaged: 0, inspected: 0, value: 0 };
    return grn.lines.reduce(
      (acc, l) => ({
        received: acc.received + l.received_qty,
        damaged: acc.damaged + l.damaged_qty,
        inspected: acc.inspected + l.received_qty + l.damaged_qty,
        value: acc.value + l.line_total,
      }),
      { received: 0, damaged: 0, inspected: 0, value: 0 },
    );
  }, [grn]);

  return {
    grn,
    loading,
    notFound,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    reverseTarget,
    printTarget,
    canMutate,
    canCreateBill,
    downloadingPdf,
    handleDownloadPdf,
    isReversed,
    totals,
    handleReverse,
  };
}
