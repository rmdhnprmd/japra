"use client";

import type {
  GoodsReceivedNoteDto,
  ProductDto,
  SupplierBillDto,
  SupplierDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import {
  fetchGrns,
  fetchInventoryProducts,
  fetchSupplierBills,
  fetchSuppliers,
} from "@/lib/workspace/workspaceClient";

const DEBITABLE_BILL_STATUSES = new Set(["APPROVED", "PARTIALLY_PAID", "PAID"]);

interface UseCreateDebitNoteMasterDataParams {
  effectiveBranchId: string;
  initialBillId: string;
  handleApiError: ReturnType<typeof useErpFeedback>["handleApiError"];
  onPrefillBill: (bill: SupplierBillDto) => void;
}

export function useCreateDebitNoteMasterData({
  effectiveBranchId,
  initialBillId,
  handleApiError,
  onPrefillBill,
}: UseCreateDebitNoteMasterDataParams) {
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [bills, setBills] = useState<SupplierBillDto[]>([]);
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, billRes, grnRes, prodRes] = await Promise.all([
        fetchSuppliers(),
        fetchSupplierBills({ branch_id: effectiveBranchId || undefined }),
        fetchGrns({ branch_id: effectiveBranchId || undefined }),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;

      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");

      if (billRes.ok && billRes.data) {
        const debitable = billRes.data.data.filter((b) =>
          DEBITABLE_BILL_STATUSES.has(b.status),
        );
        setBills(debitable);
        if (initialBillId) {
          const match = debitable.find((b) => b.id === initialBillId);
          if (match) onPrefillBill(match);
        }
      } else {
        handleApiError(billRes.data, "Failed to load supplier bills.");
      }

      if (grnRes.ok && grnRes.data) {
        setGrns(grnRes.data.data.filter((g) => g.status !== "REVERSED"));
      }
      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load product catalog.");
      }
    },
    [effectiveBranchId, handleApiError, initialBillId, onPrefillBill],
  );

  const { loading } = useErpAsyncLoad(loadMasterData);

  return { loading, suppliers, bills, grns, products };
}
