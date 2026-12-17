"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import { useCallback } from "react";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import {
  downloadDeliveryOrderPdf,
  downloadDeliveryOrdersCsv,
  downloadStockMovementsCsv,
  receiveSalesReturn,
  updateDeliveryOrderLogistics,
} from "@/lib/workspace/workspaceClient";
import type { DeliveryOrderLogisticsPayload } from "../delivery-orders/DeliveryOrderLogisticsModal";
import type { DeliveryOrderSortKey } from "../delivery-orders/deliveryOrderUtils";
import type { MovementSortKey } from "./MovementsTable";
import type { DeliveryOrderStatusFilter } from "./useMovementsWorkspace";

interface UseMovementsActionsParams {
  tab: "movements" | "delivery-orders";
  branchParam: string | undefined;
  effectiveBranchId: string | undefined;
  productId: string;
  movementType: string;
  sortKey: MovementSortKey | null;
  sortDir: ErpSortDir;
  doSearch: string;
  doStatusFilter: DeliveryOrderStatusFilter;
  doSortKey: DeliveryOrderSortKey | null;
  doSortDir: ErpSortDir;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  setErrorMessage: (message: string | null) => void;
  closeLogistics: () => void;
  reloadMovements: () => Promise<void>;
  reloadDeliveryOrders: () => Promise<void>;
  reloadDeliveryAuxData: () => Promise<void>;
}

/**
 * Mutation, PDF download, and CSV export handlers for the Stock Movements & Delivery Orders workspace.
 */
export function useMovementsActions({
  tab,
  branchParam,
  effectiveBranchId,
  productId,
  movementType,
  sortKey,
  sortDir,
  doSearch,
  doStatusFilter,
  doSortKey,
  doSortDir,
  runMutation,
  setErrorMessage,
  closeLogistics,
  reloadMovements,
  reloadDeliveryOrders,
  reloadDeliveryAuxData,
}: UseMovementsActionsParams) {
  async function handleReceiveReturn(creditNoteId: string) {
    await runMutation(() => receiveSalesReturn(creditNoteId), {
      errorFallback: "Failed to receive physical sales return.",
      successNotice:
        "Sales return physical inventory restored and Inventory/COGS GL posted.",
      onSuccess: async () => {
        await Promise.all([reloadMovements(), reloadDeliveryOrders(), reloadDeliveryAuxData()]);
      },
    });
  }

  async function handleUpdateLogistics(
    order: DeliveryOrderDto,
    payload: DeliveryOrderLogisticsPayload,
  ) {
    await runMutation(() => updateDeliveryOrderLogistics(order.id, payload), {
      errorFallback: "Failed to update delivery order logistics.",
      successNotice: `Logistics updated for ${order.do_number}.`,
      onSuccess: async () => {
        closeLogistics();
        await reloadDeliveryOrders();
      },
    });
  }

  async function handleDownloadDoPdf(order: DeliveryOrderDto) {
    const res = await downloadDeliveryOrderPdf(order.id, `${order.do_number}.pdf`, "a4");
    if (!res.ok) {
      setErrorMessage(res.error ?? "Failed to download the Delivery Order PDF.");
    }
  }

  const exportCsv = useCallback(() => {
    if (tab === "movements") {
      return downloadStockMovementsCsv({
        branch_id: effectiveBranchId,
        product_id: productId || undefined,
        movement_type: movementType || undefined,
        sort: sortKey,
        dir: sortDir,
      });
    }
    return downloadDeliveryOrdersCsv({
      branch_id: branchParam,
      q: doSearch || undefined,
      status: doStatusFilter,
      sort: doSortKey,
      dir: doSortDir,
    });
  }, [
    tab,
    effectiveBranchId,
    productId,
    movementType,
    sortKey,
    sortDir,
    branchParam,
    doSearch,
    doStatusFilter,
    doSortKey,
    doSortDir,
  ]);

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: setErrorMessage,
    fallbackError:
      tab === "movements"
        ? "Failed to export Stock Movements CSV."
        : "Failed to export Delivery Orders CSV.",
  });

  return {
    handleReceiveReturn,
    handleUpdateLogistics,
    handleDownloadDoPdf,
    exportingCsv,
    handleExportCsv,
  };
}
