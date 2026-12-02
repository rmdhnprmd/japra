"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { fetchPurchaseOrders, fetchSuppliers } from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";

/**
 * Loads supplier directory and approved linkable Purchase Orders for creating a supplier bill.
 */
export function useSupplierBillMasterData(
  effectiveBranchId: string,
  handleApiError: (data: unknown, fallbackMessage: string) => void,
) {
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, poRes] = await Promise.all([
        fetchSuppliers(),
        fetchPurchaseOrders({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      else handleApiError(poRes.data, "Failed to load purchase orders.");
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const linkableOrders = useMemo(
    () => orders.filter((po) => isPurchaseOrderApproved(po.status)),
    [orders],
  );

  return { suppliers, linkableOrders, loadingMaster };
}
