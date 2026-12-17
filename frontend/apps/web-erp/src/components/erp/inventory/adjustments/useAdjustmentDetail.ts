"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelStockAdjustment,
  downloadStockAdjustmentPdf,
  fetchStockAdjustmentDetail,
  submitStockAdjustment,
} from "@/lib/workspace/workspaceClient";
import { summarizeAdjustment } from "./adjustmentUtils";

export function useAdjustmentDetail(adjustmentId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [adjustment, setAdjustment] = useState<StockAdjustmentDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const printTarget = useOverlayTarget<StockAdjustmentDto>();
  const { downloadingPdf, handleDownloadPdf } =
    useErpPdfDownload<StockAdjustmentDto>({
      downloader: (doc, filename) =>
        downloadStockAdjustmentPdf(doc.id, filename),
      getFilename: (doc) => `${doc.adjustment_number}.pdf`,
      onError: feedback.setErrorMessage,
      fallbackError: "Failed to download Stock Adjustment PDF.",
    });

  const canMutate =
    canOperationalMutate(context, "inventory.stock_opname") ||
    canOperationalMutate(context, "inventory.manage_products");
  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const summary = useMemo(
    () => (adjustment ? summarizeAdjustment(adjustment) : null),
    [adjustment],
  );

  const canSubmit = Boolean(
    canMutate && adjustment?.status === "DRAFT" && adjustment.lines.length > 0,
  );
  const canCancel = Boolean(canMutate && adjustment?.status === "DRAFT");

  const loadDetail = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchStockAdjustmentDetail(adjustmentId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setAdjustment(res.data.data);
      } else if (res.status === 404) {
        setAdjustment(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Stock Adjustment details.");
      }
    },
    [adjustmentId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadDetail);

  const handleConfirmSubmit = useCallback(async (): Promise<boolean> => {
    if (!adjustment) return false;
    return runMutation(() => submitStockAdjustment(adjustment.id), {
      successNotice: `Adjustment ${adjustment.adjustment_number} submitted for approval.`,
      errorFallback: "Failed to submit stock adjustment.",
      onSuccess: () => {
        setSubmitModalOpen(false);
        void reload();
      },
    });
  }, [adjustment, reload, runMutation]);

  const handleConfirmCancel = useCallback(async (): Promise<boolean> => {
    if (!adjustment) return false;
    return runMutation(() => cancelStockAdjustment(adjustment.id), {
      successNotice: `Adjustment ${adjustment.adjustment_number} cancelled.`,
      errorFallback: "Failed to cancel stock adjustment.",
      onSuccess: () => {
        setCancelModalOpen(false);
        void reload();
      },
    });
  }, [adjustment, reload, runMutation]);

  return {
    adjustment,
    summary,
    loading,
    notFound,
    submitting,
    feedback,
    canMutate,
    canSubmit,
    canCancel,
    tenantTimezone,
    downloadingPdf,
    printTarget,
    submitModalOpen,
    setSubmitModalOpen,
    cancelModalOpen,
    setCancelModalOpen,
    handleDownloadPdf,
    handleConfirmSubmit,
    handleConfirmCancel,
    reload,
  };
}
