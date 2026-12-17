"use client";

import type {
  BranchTransferDestinationDto,
  InventoryBatchRecord,
  ProductDto,
  WarehouseBinRecord,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  createBranchTransfer,
  fetchBranchTransfers,
  fetchInventoryBatches,
  fetchInventoryProducts,
  fetchWarehouseBins,
} from "@/lib/workspace/workspaceClient";
import {
  buildTransferDestinationOptions,
  computeTransferSummary,
  MAX_TRANSFER_LINES,
  validateAndBuildTransferPayload,
  type TransferDestinationOption,
  type TransferLineState,
  type TransferScope,
} from "./createTransferFormUtils";

export {
  evaluateTransferLine,
  MAX_TRANSFER_LINES,
  TRANSFER_SCOPE_LABELS,
  TRANSFER_SCOPE_OPTIONS,
  type EvaluatedTransferLine,
  type TransferDestinationOption,
  type TransferLineState,
  type TransferScope,
  type TransferSummary,
} from "./createTransferFormUtils";

export function useCreateTransferForm() {
  const router = useRouter();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("INVENTORY");
  const { context, effectiveBranchId, activeBranches } = branchScope;

  const { submitting, runMutation } = useErpMutation(feedback);
  const [destinationBranches, setDestinationBranches] = useState<BranchTransferDestinationDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([]);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);

  const [destBranchId, setDestBranchId] = useState("");
  const [scope, setScope] = useState<TransferScope>("INTERNAL_UNIT");
  const [bapKey, setBapKey] = useState("");
  const [notes, setNotes] = useState("");
  const {
    lines,
    addLine: addDraftLine,
    updateLine,
    removeLine,
  } = useErpDraftLines<TransferLineState>({
    keyPrefix: "trf-line",
    minLines: 1,
    initialKeyCounter: 2,
    createInitialLines: () => [
      { key: "trf-line-1", product_id: "", requested_qty: "1", notes: "" },
    ],
    createLine: (key) => ({ key, product_id: "", requested_qty: "1", notes: "" }),
  });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [trfRes, prodRes, batchRes, binRes] = await Promise.all([
        fetchBranchTransfers(effectiveBranchId || undefined),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
        fetchInventoryBatches({
          branch_id: effectiveBranchId || undefined,
          status: "ACTIVE",
        }).catch(() => ({ batches: [] as InventoryBatchRecord[] })),
        fetchWarehouseBins(effectiveBranchId || undefined).catch(() => ({
          bins: [] as WarehouseBinRecord[],
        })),
      ]);
      if (!isCurrent()) return;
      setBatches(batchRes.batches ?? []);
      setBins((binRes.bins ?? []).filter((b) => b.is_active));
      if (trfRes.ok && trfRes.data) {
        if (trfRes.data.destination_branches) {
          setDestinationBranches(trfRes.data.destination_branches);
        }
      } else {
        handleApiError(trfRes.data, "Failed to load transfer destination branches.");
      }
      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load the origin branch product catalog.");
      }
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const branchOptions = useMemo<TransferDestinationOption[]>(
    () =>
      buildTransferDestinationOptions(
        destinationBranches,
        activeBranches,
        context?.organization.business_units,
        effectiveBranchId,
      ),
    [destinationBranches, activeBranches, context?.organization.business_units, effectiveBranchId],
  );

  const selectedDestination = useMemo(
    () => branchOptions.find((b) => b.id === destBranchId) ?? null,
    [branchOptions, destBranchId],
  );

  const isCrossUnit = Boolean(
    branchScope.effectiveBranch?.business_unit_id &&
      selectedDestination?.business_unit_id &&
      branchScope.effectiveBranch.business_unit_id !== selectedDestination.business_unit_id,
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  function handleOriginChange(nextOrigin: string) {
    branchScope.setManualBranchId(nextOrigin);
    if (destBranchId === nextOrigin) {
      setDestBranchId("");
    }
  }

  function handleDestinationChange(nextDest: string) {
    setDestBranchId(nextDest);
    const matched = branchOptions.find((b) => b.id === nextDest);
    if (
      matched?.business_unit_id &&
      branchScope.effectiveBranch?.business_unit_id &&
      matched.business_unit_id !== branchScope.effectiveBranch.business_unit_id &&
      scope === "INTERNAL_UNIT"
    ) {
      setScope("INTER_UNIT_REQUISITION");
    }
  }

  function addLine() {
    if (lines.length >= MAX_TRANSFER_LINES) return;
    addDraftLine();
  }

  const summary = useMemo(
    () => computeTransferSummary(lines, productMap, effectiveBranchId),
    [lines, productMap, effectiveBranchId],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildTransferPayload({
      effectiveBranchId,
      destBranchId,
      isCrossUnit,
      scope,
      bapKey,
      notes,
      lines,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    await runMutation(() => createBranchTransfer(validation.payload), {
      errorFallback: "Failed to create branch transfer.",
      onSuccess: (res) => {
        const transferNo = res.data?.data?.transfer_number ?? "Transfer";
        feedback.setNotice(`Branch Transfer ${transferNo} created.`);
        router.push(`/inventory/transfers?created=${encodeURIComponent(transferNo)}`);
      },
    });
  }

  return {
    feedback,
    branchScope,
    branchOptions,
    selectedDestination,
    isCrossUnit,
    products,
    productMap,
    batches,
    bins,
    loadingMaster,
    submitting,
    destBranchId,
    scope,
    setScope,
    bapKey,
    setBapKey,
    notes,
    setNotes,
    lines,
    summary,
    handleOriginChange,
    handleDestinationChange,
    addLine,
    updateLine,
    removeLine,
    handleSubmit,
  };
}
