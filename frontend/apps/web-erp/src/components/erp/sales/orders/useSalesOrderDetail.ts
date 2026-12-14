"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { extractApiErrorCode } from "@/components/erp/sales/shared/salesDocumentUtils";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelSalesOrder,
  downloadSalesOrderPdf,
  fetchSalesOrderDetail,
  submitSalesOrder,
  updateSalesOrder,
} from "@/lib/workspace/workspaceClient";
import type { UpdateDraftSalesOrderPayload } from "./SalesOrderEditModal";

export function useSalesOrderDetail(soId: string) {
  const detail = useErpDocumentDetail<SalesOrderDetailDto>({
    documentId: soId,
    fetcher: fetchSalesOrderDetail,
    errorFallback: "Failed to load Sales Order details.",
  });

  const editTarget = useOverlayTarget<SalesOrderDetailDto>();
  const cancelTarget = useOverlayTarget<SalesOrderDetailDto>();
  const submitTarget = useOverlayTarget<SalesOrderDetailDto>();
  const printTarget = useOverlayTarget<SalesOrderDetailDto>();
  const [escalateCreditOverride, setEscalateCreditOverride] = useState(false);
  const [creditOverrideRequired, setCreditOverrideRequired] = useState(false);
  const [overridePendingSoId, setOverridePendingSoId] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const canMutateOrder = canOperationalMutate(detail.context, "sales.create_order");
  const canDispatch = canOperationalMutate(detail.context, "inventory.dispatch_outbound");
  const canCreateInvoice = canOperationalMutate(detail.context, "sales.create_invoice");
  const canVerifyAr = canOperationalMutate(detail.context, "sales.verify_ar");
  const order = detail.data;

  const subtotal = useMemo(
    () =>
      order
        ? order.lines.reduce((sum, l) => sum + l.ordered_qty * l.unit_price, 0)
        : 0,
    [order],
  );
  const { taxAmount } = useMemo(
    () =>
      computeDocumentCardAmounts(
        order?.total_amount ?? 0,
        subtotal - (order?.discount_amount ?? 0),
      ),
    [order?.total_amount, order?.discount_amount, subtotal],
  );

  async function handleUpdateDraft(
    targetId: string,
    payload: UpdateDraftSalesOrderPayload,
  ): Promise<boolean> {
    return detail.runMutation(
      () => updateSalesOrder(targetId, payload as unknown as Record<string, unknown>),
      {
        errorFallback: "Failed to update Sales Order draft.",
        onSuccess: async () => {
          editTarget.close();
          detail.feedback.setNotice("Sales Order draft updated.");
          await detail.reload();
        },
      },
    );
  }

  async function handleCancelDraft(targetId: string): Promise<boolean> {
    return detail.runMutation(() => cancelSalesOrder(targetId), {
      errorFallback: "Failed to cancel Sales Order draft.",
      onSuccess: async (res) => {
        cancelTarget.close();
        detail.feedback.setNotice(
          `Draft Sales Order ${res.data?.data.so_number ?? ""} cancelled.`,
        );
        await detail.reload();
      },
    });
  }

  function openSubmitModal(
    targetOrder: SalesOrderDetailDto,
    options?: { escalateOverride?: boolean },
  ) {
    const startEscalated =
      Boolean(options?.escalateOverride) || overridePendingSoId === targetOrder.id;
    detail.setModalError(null);
    setEscalateCreditOverride(startEscalated);
    setCreditOverrideRequired(startEscalated);
    submitTarget.openWith(targetOrder);
  }

  function closeSubmitModal() {
    detail.setModalError(null);
    setEscalateCreditOverride(false);
    setCreditOverrideRequired(false);
    submitTarget.close();
  }

  async function handleConfirmSubmit(): Promise<void> {
    const target = submitTarget.target;
    if (!target) return;
    await detail.runMutation(
      () => submitSalesOrder(target.id, { escalate_credit_override: escalateCreditOverride }),
      {
        errorFallback: "Failed to submit Sales Order.",
        onError: (res) => {
          if (extractApiErrorCode(res.data) === "CREDIT_LIMIT_EXCEEDED") {
            setOverridePendingSoId(target.id);
            setCreditOverrideRequired(true);
            setEscalateCreditOverride(true);
          }
        },
        onSuccess: async (res) => {
          setOverridePendingSoId(null);
          setCreditOverrideRequired(false);
          setEscalateCreditOverride(false);
          submitTarget.close();
          const nextStatus = res.data?.data?.status;
          detail.feedback.setNotice(
            nextStatus === "PENDING_APPROVAL"
              ? `${target.so_number} submitted for management approval.`
              : `${target.so_number} confirmed and ready for fulfillment.`,
          );
          await detail.reload();
        },
      },
    );
  }

  async function handleDownloadPdf(): Promise<void> {
    if (!order) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingPdf(true);
    try {
      const res = await downloadSalesOrderPdf(order.id, `${order.so_number}.pdf`);
      if (!res.ok) {
        detail.feedback.setErrorMessage(res.error ?? "Failed to download Sales Order PDF.");
      }
    } finally {
      setDownloadingPdf(false);
    }
  }

  return {
    ...detail,
    order,
    canMutateOrder,
    canDispatch,
    canCreateInvoice,
    canVerifyAr,
    downloadingPdf,
    subtotal,
    taxAmount,
    isDispatchable: order
      ? order.status === "CONFIRMED" || order.status === "PARTIALLY_DELIVERED"
      : false,
    isInvoiceable: order
      ? order.status === "CONFIRMED" ||
        order.status === "PARTIALLY_DELIVERED" ||
        order.status === "DELIVERED"
      : false,
    editTarget,
    cancelTarget,
    submitTarget,
    printTarget,
    escalateCreditOverride,
    setEscalateCreditOverride,
    creditOverrideRequired,
    overridePendingSoId,
    openSubmitModal,
    closeSubmitModal,
    handleUpdateDraft,
    handleCancelDraft,
    handleConfirmSubmit,
    handleDownloadPdf,
  };
}
