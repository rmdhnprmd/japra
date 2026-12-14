"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { dispatchDeliveryOrder, fetchSalesOrders } from "@/lib/workspace/workspaceClient";
import {
  buildDeliveryLineDefaults,
  buildZeroDeliveryLineQtys,
  computeDeliveryOrderSummary,
  validateAndBuildDeliveryOrderPayload,
  type DeliveryResolutionMode,
} from "./createDeliveryOrderFormUtils";

export {
  DELIVERY_RESOLUTION_LABELS,
  DELIVERY_RESOLUTION_OPTIONS,
  type DeliveryOrderSummary,
  type DeliveryResolutionMode,
} from "./createDeliveryOrderFormUtils";

export function useCreateDeliveryOrderForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSoId = searchParams.get("so_id") ?? "";

  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;
  const [deliverableSos, setDeliverableSos] = useState<SalesOrderDto[]>([]);

  const [selectedSoId, setSelectedSoId] = useState("");
  const [resolutionMode, setResolutionMode] = useState<DeliveryResolutionMode>("NORMAL");
  const [courier, setCourier] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lineQtys, setLineQtys] = useState<Record<string, string>>({});

  const loadOrders = useCallback(
    async (isCurrent: () => boolean) => {
      const soRes = await fetchSalesOrders({
        branch_id: branchParam,
        deliverable_only: true,
      });
      if (!isCurrent()) return;
      if (soRes.ok && soRes.data) {
        const list = soRes.data.data;
        setDeliverableSos(list);
        if (initialSoId) {
          const matched = list.find((so) => so.id === initialSoId);
          if (matched) {
            setSelectedSoId(matched.id);
            setLineQtys(buildDeliveryLineDefaults(matched));
          }
        }
      } else {
        handleApiError(soRes.data, "Failed to load deliverable sales orders.");
      }
    },
    [branchParam, handleApiError, initialSoId],
  );

  const { loading } = useErpAsyncLoad(loadOrders);

  const selectedSo = useMemo(
    () => deliverableSos.find((so) => so.id === selectedSoId) ?? null,
    [deliverableSos, selectedSoId],
  );

  const deliverableLines = useMemo(
    () => (selectedSo ? selectedSo.lines.filter((line) => line.remaining_qty > 0) : []),
    [selectedSo],
  );

  function handleSelectSo(soId: string) {
    setSelectedSoId(soId);
    const matched = deliverableSos.find((so) => so.id === soId);
    setLineQtys(buildDeliveryLineDefaults(matched));
  }

  function handleFillRemaining() {
    setLineQtys(buildDeliveryLineDefaults(selectedSo ?? undefined));
  }

  function handleClearQty() {
    if (!selectedSo) return;
    setLineQtys(buildZeroDeliveryLineQtys(deliverableLines));
  }

  function updateLineQty(lineId: string, value: string) {
    setLineQtys((prev) => ({ ...prev, [lineId]: value }));
  }

  const summary = useMemo(
    () => computeDeliveryOrderSummary(selectedSo, deliverableLines, lineQtys),
    [deliverableLines, lineQtys, selectedSo],
  );

  const isSameMaker = Boolean(
    context?.user.id && selectedSo?.created_by && selectedSo.created_by === context.user.id,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildDeliveryOrderPayload({
      selectedSo,
      deliverableLines,
      lineQtys,
      summary,
      branchParam,
      courier,
      trackingNo,
      notes,
      resolutionMode,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    await runMutation(() => dispatchDeliveryOrder(validation.payload), {
      errorFallback: "Failed to process the outbound delivery order.",
      onSuccess: (res) => {
        const createdDo = res.data?.data;
        if (!createdDo) return;
        feedback.setNotice(`Delivery Order ${createdDo.do_number} dispatched.`);
        router.push(
          `/inventory/movements?tab=delivery-orders&dispatched=${encodeURIComponent(createdDo.do_number)}`,
        );
      },
    });
  }

  return {
    feedback,
    loading,
    submitting,
    deliverableSos,
    selectedSoId,
    selectedSo,
    deliverableLines,
    resolutionMode,
    setResolutionMode,
    courier,
    setCourier,
    trackingNo,
    setTrackingNo,
    notes,
    setNotes,
    lineQtys,
    summary,
    isSameMaker,
    handleSelectSo,
    handleFillRemaining,
    handleClearQty,
    updateLineQty,
    handleSubmit,
  };
}
