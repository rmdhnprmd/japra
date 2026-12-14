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
  onLoaded?: (suppliers: SupplierDto[], linkableOrders: PurchaseOrderDto[]) => void,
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
      const loadedSuppliers = supRes.ok && supRes.data ? supRes.data.data : [];
      const loadedOrders = poRes.ok && poRes.data ? poRes.data.data : [];
      if (supRes.ok && supRes.data) setSuppliers(loadedSuppliers);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (poRes.ok && poRes.data) setOrders(loadedOrders);
      else handleApiError(poRes.data, "Failed to load purchase orders.");
      onLoaded?.(
        loadedSuppliers,
        loadedOrders.filter((po) => isPurchaseOrderApproved(po.status)),
      );
    },
    [effectiveBranchId, handleApiError, onLoaded],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const linkableOrders = useMemo(
    () => orders.filter((po) => isPurchaseOrderApproved(po.status)),
    [orders],
  );

  return { suppliers, linkableOrders, loadingMaster };
}
