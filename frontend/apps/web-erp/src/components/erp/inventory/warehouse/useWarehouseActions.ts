"use client";

import type { InventoryBatchRecord, WarehouseBinRecord } from "@japra/api-contract";
import { useCallback } from "react";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import {
  downloadWarehouseBatchesCsv,
  downloadWarehouseBinsCsv,
  downloadWarehouseExpiryAlertsCsv,
  transferBatchBin,
  updateBatchStatus,
  updateWarehouseBin,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import type { WarehouseTab } from "./warehouseUtils";

interface UseWarehouseActionsParams {
  tab: WarehouseTab;
  search: string;
  branchParam: string | undefined;
  reload: () => Promise<void>;
  setNotice: (message: string | null) => void;
  setErrorMessage: (message: string | null) => void;
  clearFeedback: () => void;
  clearRedirectBanner: () => void;
}

/**
 * Bin/batch mutation and CSV export handlers for the Warehouse Advanced workspace.
 */
export function useWarehouseActions({
  tab,
  search,
  branchParam,
  reload,
  setNotice,
  setErrorMessage,
  clearFeedback,
  clearRedirectBanner,
}: UseWarehouseActionsParams) {
  const { submitting, runAction } = useErpAsyncAction(setErrorMessage);

  const refreshWithNotice = useCallback(
    async (message: string) => {
      clearFeedback();
      await reload();
      setNotice(message);
    },
    [clearFeedback, reload, setNotice],
  );

  const handleTransferBin = useCallback(
    async (batch: InventoryBatchRecord, toBinId: string) => {
      if (!toBinId || toBinId === batch.bin_id) return;
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => transferBatchBin(batch.id, { to_bin_id: toBinId }), {
        errorFallback: "Bin transfer failed.",
        onSuccess: () => refreshWithNotice(`Batch ${batch.batch_number} transferred to new bin.`),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const handleToggleBatchStatus = useCallback(
    async (batch: InventoryBatchRecord) => {
      const nextStatus = batch.status === "QUARANTINE" ? "ACTIVE" : "QUARANTINE";
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => updateBatchStatus(batch.id, { status: nextStatus }), {
        errorFallback: "Status update failed.",
        onSuccess: () => refreshWithNotice(`Batch ${batch.batch_number} marked ${nextStatus}.`),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const handleToggleBinActive = useCallback(
    async (bin: WarehouseBinRecord) => {
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => updateWarehouseBin(bin.id, { is_active: !bin.is_active }), {
        errorFallback: "Failed to update bin.",
        onSuccess: () =>
          refreshWithNotice(
            `Bin ${bin.bin_code} ${bin.is_active ? "deactivated" : "activated"}.`,
          ),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const exportCsv = useCallback(() => {
    const q = search.trim() || undefined;
    if (tab === "bins") {
      return downloadWarehouseBinsCsv({ branch_id: branchParam, search: q });
    }
    if (tab === "expiry") {
      return downloadWarehouseExpiryAlertsCsv({
        branch_id: branchParam,
        days: 90,
        search: q,
      });
    }
    return downloadWarehouseBatchesCsv({ branch_id: branchParam, search: q });
  }, [branchParam, search, tab]);

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: setErrorMessage,
    fallbackError: "Failed to export Warehouse CSV.",
  });

  return {
    submitting,
    exportingCsv,
    handleExportCsv,
    handleTransferBin,
    handleToggleBatchStatus,
    handleToggleBinActive,
    refreshWithNotice,
  };
}
