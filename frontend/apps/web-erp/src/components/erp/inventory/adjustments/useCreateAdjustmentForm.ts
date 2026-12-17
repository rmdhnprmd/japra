"use client";

import type {
  InventoryBatchRecord,
  ProductDto,
  StockAdjustmentReasonCode,
  WarehouseBinRecord,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createStockAdjustment,
  fetchInventoryBatches,
  fetchInventoryProducts,
  fetchWarehouseBins,
  submitStockAdjustment,
} from "@/lib/workspace/workspaceClient";
import { resolveReasonMeta } from "./adjustmentUtils";
import {
  type AdjustmentDraftLineState,
  type AdjustmentSummary,
  MAX_ADJUSTMENT_LINES,
  computeAdjustmentSummary,
  evaluateAdjustmentLine,
  validateAndBuildAdjustmentPayload,
} from "./createAdjustmentFormUtils";

export {
  type AdjustmentDraftLineState,
  type AdjustmentSummary,
  MAX_ADJUSTMENT_LINES,
  evaluateAdjustmentLine,
};

export function useCreateAdjustmentForm() {
  const router = useRouter();
  const feedback = useErpFeedback();
  const branchScope = useModuleBranchScope("INVENTORY");
  const { effectiveBranchId } = branchScope;
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([]);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);
  const [reasonCode, setReasonCode] =
    useState<StockAdjustmentReasonCode>("DAMAGED");
  const [adjustmentDate, setAdjustmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState("");
  const [submitAfterCreate, setSubmitAfterCreate] = useState(false);

  const { lines, addLine, updateLine, removeLine } =
    useErpDraftLines<AdjustmentDraftLineState>({
      keyPrefix: "adj-line",
      minLines: 1,
      initialKeyCounter: 2,
      createInitialLines: () => [
        { key: "adj-line-1", product_id: "", qty: "1", notes: "" },
      ],
      createLine: (key) => ({ key, product_id: "", qty: "1", notes: "" }),
    });

  const loadProducts = useCallback(
    async (isCurrent: () => boolean) => {
      if (!effectiveBranchId) {
        setProducts([]);
        setBatches([]);
        setBins([]);
        return;
      }
      const [res, batchRes, binRes] = await Promise.all([
        fetchInventoryProducts({ branch_id: effectiveBranchId }),
        fetchInventoryBatches({
          branch_id: effectiveBranchId,
          status: "ACTIVE",
        }).catch(() => ({ batches: [] as InventoryBatchRecord[] })),
        fetchWarehouseBins(effectiveBranchId).catch(() => ({
          bins: [] as WarehouseBinRecord[],
        })),
      ]);
      if (!isCurrent()) return;
      setBatches(batchRes.batches ?? []);
      setBins((binRes.bins ?? []).filter((b) => b.is_active));
      if (res.ok && res.data) {
        setProducts(res.data.data.filter((p) => p.is_stock_tracked && !p.deleted_at));
      } else {
        feedback.handleApiError(res.data, "Failed to load branch product catalog.");
      }
    },
    [effectiveBranchId, feedback],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadProducts);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const reasonMeta = resolveReasonMeta(reasonCode);

  const summary = useMemo(
    () =>
      computeAdjustmentSummary(
        lines,
        productMap,
        effectiveBranchId,
        reasonMeta.direction,
      ),
    [lines, productMap, effectiveBranchId, reasonMeta.direction],
  );

  const handleSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const validated = validateAndBuildAdjustmentPayload({
        effectiveBranchId,
        adjustmentDate,
        reasonCode,
        direction: reasonMeta.direction,
        notes,
        lines,
        productMap,
      });
      if (!validated.ok) {
        feedback.setErrorMessage(validated.error);
        return;
      }

      const createdRes = await executeMutation(
        () => createStockAdjustment(validated.payload),
        { errorFallback: "Failed to create stock adjustment." },
      );

      if (!createdRes?.ok || !createdRes.data) return;
      const created = createdRes.data.data;

      if (submitAfterCreate) {
        await executeMutation(() => submitStockAdjustment(created.id), {
          successNotice: `Adjustment ${created.adjustment_number} submitted for approval.`,
          errorFallback: "Draft created, but submission failed.",
        });
      } else {
        feedback.setNotice(`Adjustment draft ${created.adjustment_number} created.`);
      }
      router.push(`/inventory/adjustments/${created.id}`);
    },
    [
      adjustmentDate,
      effectiveBranchId,
      executeMutation,
      feedback,
      lines,
      notes,
      productMap,
      reasonCode,
      reasonMeta.direction,
      router,
      submitAfterCreate,
    ],
  );

  return {
    branchScope,
    feedback,
    loadingMaster,
    submitting,
    products,
    productMap,
    batches,
    bins,
    reasonCode,
    setReasonCode,
    reasonMeta,
    adjustmentDate,
    setAdjustmentDate,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine,
    removeLine,
    summary,
    submitAfterCreate,
    setSubmitAfterCreate,
    handleSubmit,
  };
}
