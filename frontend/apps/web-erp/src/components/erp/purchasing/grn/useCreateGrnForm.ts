"use client";

import type { PurchaseOrderDto, WarehouseBinRecord } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchPurchaseOrders,
  fetchWarehouseBins,
  recordGrn,
} from "@/lib/workspace/workspaceClient";
import {
  buildGrnPoLineMaps,
  buildGrnZeroQtyMap,
  computeGrnSummary,
  validateAndBuildGrnPayload,
} from "./createGrnFormUtils";

/**
 * Coordinates loading receivable purchase orders, line inspections, and GRN submission.
 */
export function useCreateGrnForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPoId = searchParams.get("po_id") ?? "";

  const { branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;
  const [receivableOrders, setReceivableOrders] = useState<PurchaseOrderDto[]>([]);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);

  const [selectedPoId, setSelectedPoId] = useState("");
  const [deliveryNo, setDeliveryNo] = useState("");
  const [notes, setNotes] = useState("");
  const [goodQtyMap, setGoodQtyMap] = useState<Record<string, string>>({});
  const [damagedQtyMap, setDamagedQtyMap] = useState<Record<string, string>>({});
  const [lineNotesMap, setLineNotesMap] = useState<Record<string, string>>({});
  const [batchNoMap, setBatchNoMap] = useState<Record<string, string>>({});
  const [expiryDateMap, setExpiryDateMap] = useState<Record<string, string>>({});
  const [binIdMap, setBinIdMap] = useState<Record<string, string>>({});

  const applyPoLineDefaults = useCallback((po: PurchaseOrderDto | undefined) => {
    const maps = buildGrnPoLineMaps(po);
    setGoodQtyMap(maps.goodQtyMap);
    setDamagedQtyMap(maps.damagedQtyMap);
    setLineNotesMap(maps.lineNotesMap);
    setBatchNoMap(maps.batchNoMap);
    setExpiryDateMap(maps.expiryDateMap);
    setBinIdMap(maps.binIdMap);
  }, []);

  const loadOrders = useCallback(
    async (isCurrent: () => boolean) => {
      const [poRes, binsRes] = await Promise.all([
        fetchPurchaseOrders({
          branch_id: branchParam,
          receivable_only: "true",
        }),
        fetchWarehouseBins(branchParam || undefined).catch(() => ({ bins: [] as WarehouseBinRecord[] })),
      ]);
      if (!isCurrent()) return;
      setBins((binsRes.bins ?? []).filter((b) => b.is_active));
      if (poRes.ok && poRes.data) {
        const list = poRes.data.data;
        setReceivableOrders(list);
        if (initialPoId) {
          const matched = list.find((po) => po.id === initialPoId);
          if (matched) {
            setSelectedPoId(matched.id);
            applyPoLineDefaults(matched);
          }
        }
      } else {
        handleApiError(poRes.data, "Failed to load receivable purchase orders.");
      }
    },
    [applyPoLineDefaults, branchParam, handleApiError, initialPoId],
  );

  const { loading } = useErpAsyncLoad(loadOrders);

  const selectedPo = useMemo(
    () => receivableOrders.find((po) => po.id === selectedPoId) ?? null,
    [receivableOrders, selectedPoId],
  );

  function handleSelectPo(poId: string) {
    setSelectedPoId(poId);
    applyPoLineDefaults(receivableOrders.find((item) => item.id === poId));
  }

  function handleFillRemaining() {
    applyPoLineDefaults(selectedPo ?? undefined);
  }

  function handleClearQty() {
    if (!selectedPo) return;
    const zeroMap = buildGrnZeroQtyMap(selectedPo);
    setGoodQtyMap(zeroMap);
    setDamagedQtyMap({ ...zeroMap });
  }

  const setGoodQty = useCallback((lineId: string, value: string) => {
    setGoodQtyMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const setDamagedQty = useCallback((lineId: string, value: string) => {
    setDamagedQtyMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const setLineNote = useCallback((lineId: string, value: string) => {
    setLineNotesMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const setBatchNo = useCallback((lineId: string, value: string) => {
    setBatchNoMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const setExpiryDate = useCallback((lineId: string, value: string) => {
    setExpiryDateMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const setBinId = useCallback((lineId: string, value: string) => {
    setBinIdMap((prev) => ({ ...prev, [lineId]: value }));
  }, []);

  const summary = useMemo(
    () => computeGrnSummary(selectedPo, goodQtyMap, damagedQtyMap),
    [selectedPo, goodQtyMap, damagedQtyMap],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildGrnPayload({
      selectedPo,
      summary,
      branchParam,
      deliveryNo,
      notes,
      goodQtyMap,
      damagedQtyMap,
      lineNotesMap,
      batchNoMap,
      expiryDateMap,
      binIdMap,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    await runMutation(() => recordGrn(validation.payload), {
      errorFallback: "Failed to record the Goods Received Note (GRN).",
      onSuccess: (res) => {
        const createdGrn = res.data?.data;
        if (!createdGrn) return;
        router.push(`/purchasing/grn?created=${encodeURIComponent(createdGrn.grn_number)}`);
      },
    });
  }

  return {
    feedback,
    loading,
    submitting,
    receivableOrders,
    bins,
    selectedPoId,
    selectedPo,
    deliveryNo,
    setDeliveryNo,
    notes,
    setNotes,
    goodQtyMap,
    setGoodQty,
    damagedQtyMap,
    setDamagedQty,
    lineNotesMap,
    setLineNote,
    batchNoMap,
    setBatchNo,
    expiryDateMap,
    setExpiryDate,
    binIdMap,
    setBinId,
    summary,
    handleSelectPo,
    handleFillRemaining,
    handleClearQty,
    handleSubmit,
  };
}
