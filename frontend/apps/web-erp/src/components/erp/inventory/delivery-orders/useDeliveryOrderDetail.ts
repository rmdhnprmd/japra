"use client";

import type { DeliveryOrderDetailDto, DeliveryOrderDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadDeliveryOrderPdf,
  fetchDeliveryOrderDetail,
  updateDeliveryOrderLogistics,
} from "@/lib/workspace/workspaceClient";
import type { DeliveryOrderLogisticsPayload } from "./DeliveryOrderLogisticsModal";
import { summarizeDeliveryOrderFulfillment } from "./deliveryOrderUtils";

export function useDeliveryOrderDetail(deliveryOrderId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [order, setOrder] = useState<DeliveryOrderDetailDto | null>(null);
  const [notFound, setNotFound] = useState(false);

  const printTarget = useOverlayTarget<DeliveryOrderDto>();
  const logisticsTarget = useOverlayTarget<DeliveryOrderDto>();

  const canUpdateLogistics = canOperationalMutate(
    context,
    "inventory.dispatch_outbound",
  );

  const loadOrder = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchDeliveryOrderDetail(deliveryOrderId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setOrder(res.data.data);
      } else if (res.status === 404) {
        setOrder(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Delivery Order details.");
      }
    },
    [deliveryOrderId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadOrder);

  const summary = useMemo(
    () => (order ? summarizeDeliveryOrderFulfillment(order) : null),
    [order],
  );

  const cogsTotal = useMemo(() => {
    if (!order) return 0;
    return order.lines.reduce(
      (acc, line) =>
        acc + (Number(line.dispatched_qty) || 0) * (Number(line.unit_cost_snapshot) || 0),
      0,
    );
  }, [order]);

  const handleDownloadPdf = useCallback(
    async (target: DeliveryOrderDto) => {
      const res = await downloadDeliveryOrderPdf(
        target.id,
        `${target.do_number}.pdf`,
        "a4",
      );
      if (!res.ok) {
        feedback.setErrorMessage(
          res.error ?? "Failed to download the Delivery Order PDF.",
        );
      }
    },
    [feedback],
  );

  const handleUpdateLogistics = useCallback(
    async (target: DeliveryOrderDto, payload: DeliveryOrderLogisticsPayload) => {
      await runMutation(() => updateDeliveryOrderLogistics(target.id, payload), {
        errorFallback: "Failed to update delivery order logistics.",
        successNotice: `Logistics updated for ${target.do_number}.`,
        onSuccess: async () => {
          logisticsTarget.close();
          await reload();
        },
      });
    },
    [logisticsTarget, reload, runMutation],
  );

  return {
    order,
    summary,
    cogsTotal,
    loading,
    notFound,
    reload,
    feedback,
    submitting,
    canUpdateLogistics,
    printTarget,
    logisticsTarget,
    handleDownloadPdf,
    handleUpdateLogistics,
  };
}
