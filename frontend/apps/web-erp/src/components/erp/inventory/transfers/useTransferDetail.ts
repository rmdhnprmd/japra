"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  dispatchBranchTransfer,
  downloadBranchTransferPdf,
  fetchBranchTransferDetail,
  receiveBranchTransfer,
} from "@/lib/workspace/workspaceClient";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import type { TransferReceivePayload } from "./TransferReceiveForm";
import {
  canDispatchTransfer,
  canReceiveTransfer,
  summarizeTransfer,
  type TransferPermissionContext,
} from "./transferUtils";

/**
 * View-model hook for the Branch Transfer Detail workspace.
 * Manages single-record fetch, RBAC/SoD permissions, and dispatch/receive mutations.
 */
export function useTransferDetail(transferId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [transfer, setTransfer] = useState<BranchTransferDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [showReceiveForm, setShowReceiveForm] = useState(false);

  const printTarget = useOverlayTarget<BranchTransferDto>();
  const { downloadingPdf, handleDownloadPdf } = useErpPdfDownload<BranchTransferDto>({
    downloader: (doc, filename) => downloadBranchTransferPdf(doc.id, filename),
    getFilename: (doc) => `${doc.transfer_number}.pdf`,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to download Branch Transfer PDF.",
  });

  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const permissionCtx = useMemo<TransferPermissionContext>(
    () => ({
      canMutate: canOperationalMutate(context, "inventory.branch_transfer"),
      currentUserId: context?.user.id ?? null,
      currentBranchId: context?.user.branch_id ?? null,
      isTenantAdmin: Boolean(context?.user.is_tenant_admin),
    }),
    [context],
  );

  const loadTransfer = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchBranchTransferDetail(transferId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setTransfer(res.data.data);
      } else if (res.status === 404) {
        setTransfer(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Branch Transfer details.");
      }
    },
    [transferId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadTransfer);

  const summary = useMemo(
    () => (transfer ? summarizeTransfer(transfer) : null),
    [transfer],
  );

  const canDispatch = Boolean(
    transfer && canDispatchTransfer(transfer, permissionCtx),
  );
  const canReceive = Boolean(
    transfer && canReceiveTransfer(transfer, permissionCtx),
  );

  const handleDispatch = useCallback(async () => {
    if (!transfer) return;
    await runMutation(() => dispatchBranchTransfer(transfer.id), {
      errorFallback: "Failed to dispatch transfer.",
      successNotice: "Transfer dispatched and Due From clearing GL posted.",
      onSuccess: () => reload(),
    });
  }, [reload, runMutation, transfer]);

  const handleReceive = useCallback(
    async (
      targetTransferId: string,
      payload: TransferReceivePayload,
    ): Promise<boolean> => {
      return runMutation(() => receiveBranchTransfer(targetTransferId, payload), {
        errorFallback: "Failed to receive transfer.",
        successNotice: "Transfer received and Due To clearing GL posted.",
        onSuccess: async () => {
          setShowReceiveForm(false);
          await reload();
        },
      });
    },
    [reload, runMutation],
  );

  return {
    transfer,
    summary,
    tenantTimezone,
    loading,
    notFound,
    reload,
    feedback,
    submitting,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    canDispatch,
    canReceive,
    showReceiveForm,
    setShowReceiveForm,
    handleDispatch,
    handleReceive,
  };
}
