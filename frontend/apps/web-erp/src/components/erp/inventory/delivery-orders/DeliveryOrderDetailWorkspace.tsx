"use client";

import { Copy, Download, FileText, Printer, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { DeliveryOrderDetailLinesSection } from "./DeliveryOrderDetailLinesSection";
import { DeliveryOrderDetailOverviewSection } from "./DeliveryOrderDetailOverviewSection";
import { DeliveryOrderDetailSidebar } from "./DeliveryOrderDetailSidebar";
import { DeliveryOrderLogisticsModal } from "./DeliveryOrderLogisticsModal";
import { DeliveryOrderPrintModal } from "./DeliveryOrderPrintModal";
import { copyTextWithToast } from "@/components/erp/shared/utils/copyTextWithToast";
import {
  DELIVERY_ORDER_TONE_OVERRIDES,
  canUpdateDeliveryOrderLogistics,
  formatDeliveryOrderCourierSummary,
} from "./deliveryOrderUtils";
import { useDeliveryOrderDetail } from "./useDeliveryOrderDetail";

interface DeliveryOrderDetailWorkspaceProps {
  deliveryOrderId: string;
}

export function DeliveryOrderDetailWorkspace({
  deliveryOrderId,
}: DeliveryOrderDetailWorkspaceProps) {
  const router = useRouter();
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const vm = useDeliveryOrderDetail(deliveryOrderId);
  const { order, summary, cogsTotal, feedback } = vm;

  const canEditLogistics = Boolean(
    order && vm.canUpdateLogistics && canUpdateDeliveryOrderLogistics(order),
  );
  const hasTracking = Boolean(order?.tracking_number?.trim());

  const subtitle = order
    ? [
        order.branch_name?.trim(),
        order.so_number ? `SO ${order.so_number}` : null,
        formatDeliveryOrderCourierSummary(order),
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  const overflowActions: ErpRowActionItem[] = order
    ? [
        {
          id: "download-pdf",
          label: "Download PDF",
          icon: Download,
          disabled: vm.submitting,
          onSelect: () => void vm.handleDownloadPdf(order),
        },
        ...(order.sales_order_id
          ? [
              {
                id: "open-sales-order",
                label: "Open Sales Order",
                icon: FileText,
                onSelect: () => router.push(`/sales/orders/${order.sales_order_id}`),
              },
            ]
          : []),
        {
          id: "copy-do",
          label: "Copy DO Number",
          icon: Copy,
          onSelect: () => void copyTextWithToast(order.do_number, "DO number"),
        },
        ...(hasTracking
          ? [
              {
                id: "copy-tracking",
                label: "Copy Tracking Number",
                icon: Copy,
                onSelect: () =>
                  void copyTextWithToast(
                    order.tracking_number ?? "",
                    "Tracking number",
                  ),
              },
            ]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/inventory/movements?tab=delivery-orders"
        backLabel="Back to Delivery Orders"
        icon="inventory"
        title={order ? order.do_number : "Delivery Order Details"}
        statusBadge={
          order ? (
            <ErpStatusBadge
              tone={resolveErpStatusTone(order.status, DELIVERY_ORDER_TONE_OVERRIDES)}
            >
              {formatEnumLabel(order.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          order ? (
            <>
              {canEditLogistics ? (
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  onClick={() => vm.logisticsTarget.openWith(order)}
                  className="gap-1.5"
                >
                  <Truck className="size-3.5" aria-hidden />
                  <span>{hasTracking ? "Update Tracking" : "Add Tracking"}</span>
                </ErpButton>
              ) : null}
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => vm.printTarget.openWith(order)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print DO</span>
              </ErpButton>
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for delivery order ${order.do_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                  triggerRef={actionsTriggerRef}
                />
              ) : null}
            </>
          ) : null
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Delivery Order could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        topBand={
          order?.trace ? (
            <ErpDocumentTraceWidget trace={order.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          order && summary ? (
            <ErpSplitFormCanvas>
              <DeliveryOrderDetailOverviewSection order={order} summary={summary} />
              <DeliveryOrderDetailLinesSection order={order} summary={summary} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          order && summary ? (
            <DeliveryOrderDetailSidebar
              order={order}
              summary={summary}
              cogsTotal={cogsTotal}
            />
          ) : null
        }
      />

      <DeliveryOrderPrintModal
        open={vm.printTarget.open}
        order={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />

      <DeliveryOrderLogisticsModal
        open={vm.logisticsTarget.open}
        order={vm.logisticsTarget.target}
        submitting={vm.submitting}
        onClose={vm.logisticsTarget.close}
        onExited={vm.logisticsTarget.clear}
        onSubmit={vm.handleUpdateLogistics}
      />
    </>
  );
}
