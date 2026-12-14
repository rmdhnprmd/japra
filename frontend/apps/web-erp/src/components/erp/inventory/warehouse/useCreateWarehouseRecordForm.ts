"use client";

import type { BatchSourceType, ProductDto, WarehouseBinRecord } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import {
  createWarehouseBin,
  fetchWarehouseBins,
  receiveInventoryBatch,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import {
  formatBinCoordinates,
  parseWarehouseCreateMode,
  type WarehouseCreateMode,
} from "./warehouseUtils";

export function useCreateWarehouseRecordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const feedback = useErpFeedback();
  const { setErrorMessage, clearFeedback } = feedback;
  const branchScope = useModuleBranchScope("INVENTORY");
  const { effectiveBranchId } = branchScope;

  const { submitting, runAction } = useErpAsyncAction(setErrorMessage);

  const [mode, setMode] = useState<WarehouseCreateMode>(() =>
    parseWarehouseCreateMode(searchParams.get("mode")),
  );
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  // Batch receipt state
  const [productId, setProductId] = useState("");
  const [binId, setBinId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [sourceType, setSourceType] = useState<BatchSourceType>("MANUAL");
  const [qty, setQty] = useState("10");
  const [unitCost, setUnitCost] = useState("0");
  const [manufacturedDate, setManufacturedDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");

  // Bin creation state
  const [binCode, setBinCode] = useState("");
  const [binName, setBinName] = useState("");
  const [zone, setZone] = useState("");
  const [aisle, setAisle] = useState("");
  const [rack, setRack] = useState("");
  const [level, setLevel] = useState("");
  const [capacityQty, setCapacityQty] = useState("");

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
      try {
        const [binRes, prodRes] = await Promise.all([
          fetchWarehouseBins(effectiveBranchId || undefined),
          fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
        ]);
        if (!isCurrent()) return;
        setBins(binRes.bins);
        setProducts(prodRes.ok ? prodRes.data.data : []);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load warehouse master catalog.",
        );
      }
    },
    [effectiveBranchId, setErrorMessage],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const branchBins = useMemo(
    () =>
      bins.filter(
        (b) => b.is_active && (!effectiveBranchId || b.branch_id === effectiveBranchId),
      ),
    [bins, effectiveBranchId],
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId],
  );

  const selectedBin = useMemo(
    () => branchBins.find((b) => b.id === binId) ?? null,
    [branchBins, binId],
  );

  const handleBranchChange = useCallback(
    (nextBranchId: string) => {
      branchScope.setManualBranchId(nextBranchId);
      setBinId("");
    },
    [branchScope],
  );

  const handleModeChange = useCallback(
    (nextMode: WarehouseCreateMode) => {
      clearFeedback();
      setMode(nextMode);
    },
    [clearFeedback],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!effectiveBranchId) {
      setErrorMessage("Please select a target branch first.");
      return;
    }

    if (mode === "batch") {
      const normalizedBatch = batchNumber.trim().toUpperCase();
      const parsedQty = Number(qty);
      const parsedCost = Number(unitCost) || 0;

      if (!productId || !normalizedBatch || !Number.isFinite(parsedQty) || parsedQty <= 0) {
        setErrorMessage("Select a product, enter a Batch / Lot #, and provide a positive quantity.");
        return;
      }

      if (manufacturedDate && expiryDate && expiryDate < manufacturedDate) {
        setErrorMessage("Expiry date cannot be earlier than manufactured date.");
        return;
      }

      await runAction(
        () =>
          receiveInventoryBatch({
            branch_id: effectiveBranchId,
            product_id: productId,
            bin_id: binId || undefined,
            batch_number: normalizedBatch,
            manufactured_date: manufacturedDate || undefined,
            expiry_date: expiryDate || undefined,
            qty: parsedQty,
            unit_cost: parsedCost,
            source_type: sourceType,
            notes: notes.trim() || undefined,
          }),
        {
          errorFallback: "Failed to receive inventory batch.",
          onSuccess: () => {
            router.push(
              `/inventory/warehouse?tab=batches&created=${encodeURIComponent(normalizedBatch)}&kind=batch`,
            );
          },
        },
      );
      return;
    }

    const normalizedCode = binCode.trim().toUpperCase();
    const trimmedName = binName.trim();
    if (!normalizedCode || !trimmedName) {
      setErrorMessage("Bin Code and Location Name are required.");
      return;
    }

    const parsedCapacity = capacityQty.trim() ? Number(capacityQty) : undefined;
    if (parsedCapacity !== undefined && (!Number.isFinite(parsedCapacity) || parsedCapacity < 0)) {
      setErrorMessage("Storage capacity must be zero or a positive number.");
      return;
    }

    await runAction(
      () =>
        createWarehouseBin({
          branch_id: effectiveBranchId,
          bin_code: normalizedCode,
          name: trimmedName,
          zone: zone.trim().toUpperCase() || undefined,
          aisle: aisle.trim() || undefined,
          rack: rack.trim() || undefined,
          level: level.trim() || undefined,
          capacity_qty: parsedCapacity,
        }),
      {
        errorFallback: "Failed to create warehouse bin.",
        onSuccess: () => {
          router.push(
            `/inventory/warehouse?tab=bins&created=${encodeURIComponent(normalizedCode)}&kind=bin`,
          );
        },
      },
    );
  };

  const formattedCoordinates = formatBinCoordinates({
    zone: zone.trim() ? zone.trim().toUpperCase() : null,
    aisle: aisle.trim() || null,
    rack: rack.trim() || null,
    level: level.trim() || null,
  });

  return {
    feedback,
    branchScope,
    loadingMaster,
    submitting,
    mode,
    handleModeChange,
    handleBranchChange,
    products,
    branchBins,
    selectedProduct,
    selectedBin,
    // Batch fields
    productId,
    setProductId,
    binId,
    setBinId,
    batchNumber,
    setBatchNumber,
    sourceType,
    setSourceType,
    qty,
    setQty,
    unitCost,
    setUnitCost,
    manufacturedDate,
    setManufacturedDate,
    expiryDate,
    setExpiryDate,
    notes,
    setNotes,
    // Bin fields
    binCode,
    setBinCode,
    binName,
    setBinName,
    zone,
    setZone,
    aisle,
    setAisle,
    rack,
    setRack,
    level,
    setLevel,
    capacityQty,
    setCapacityQty,
    formattedCoordinates,
    handleSubmit,
  };
}
