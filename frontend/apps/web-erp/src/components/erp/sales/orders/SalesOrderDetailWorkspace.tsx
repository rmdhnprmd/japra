"use client";

import { Ban, Pencil, Printer, Receipt, Send, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  SalesOrderDetailLinesSection,
  SalesOrderDetailOverviewSection,
  SalesOrderDetailSidebar,
} from "./SalesOrderDetailContent";
import { SalesOrderDetailModals } from "./SalesOrderDetailModals";
import {
  resolveSalesOrderBadgeTone,
  resolveSalesOrderPrintLabel,
} from "./salesOrderUtils";
import { useSalesOrderDetail } from "./useSalesOrderDetail";

export function SalesOrderDetailWorkspace({ soId }: { soId: string }) {
  const router = useRouter();
  const vm = useSalesOrderDetail(soId);
  const { order, feedback } = vm;

  const showSubmitPrimary = Boolean(order && vm.canMutateOrder && order.status === "DRAFT");
  const showInvoicePrimary = Boolean(
    order && !showSubmitPrimary && vm.canCreateInvoice && vm.isInvoiceable,
  );
  const showDispatchPrimary = Boolean(
    order && !showSubmitPrimary && !showInvoicePrimary && vm.canDispatch && vm.isDispatchable,
  );

  const overflowActions: ErpRowActionItem[] = [];
  if (order) {
    overflowActions.push({
      id: "print",
      label: resolveSalesOrderPrintLabel(order.status),
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(order),
    });
    if (vm.canMutateOrder && order.status === "DRAFT") {
      overflowActions.push(
        {
          id: "edit",
          label: "Edit Draft",
          icon: Pencil,
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.editTarget.openWith(order);
          },
        },
        {
          id: "cancel",
          label: "Cancel Draft",
          icon: Ban,
          tone: "danger",
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.cancelTarget.openWith(order);
          },
        },
      );
    }
    if (vm.canDispatch && vm.isDispatchable && !showDispatchPrimary) {
      overflowActions.push({
        id: "dispatch-do",
        label: "Dispatch DO",
        icon: Truck,
        onSelect: () => router.push(`/inventory/movements/delivery-orders/create?so_id=${order.id}`),
      });
    }
  }

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/orders"
        backLabel="Back to Sales Orders"
        icon="sales"
        title={order ? order.so_number : "Sales Order Details"}
        statusBadge={
          order ? (
            <ErpStatusBadge tone={resolveSalesOrderBadgeTone(order.status)}>
              {formatEnumLabel(order.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={order ? formatSalesDocumentSubtitle(order) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Sales Order could not be found or is outside your current branch scope."
        notice={feedback.notice}
        errorMessage={feedback.errorMessage}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          order &&
          (showSubmitPrimary || showInvoicePrimary || showDispatchPrimary || overflowActions.length > 0) ? (
            <>
              {showSubmitPrimary ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.submitTarget.openWith(order);
                  }}
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>Submit Order</span>
                </ErpButton>
              ) : null}
              {showInvoicePrimary ? (
                <ErpLinkButton
                  href={`/sales/invoices/create?so_id=${order.id}`}
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  className="gap-1.5"
                >
                  <Receipt className="size-3.5" aria-hidden />
                  <span>Create Invoice</span>
                </ErpLinkButton>
              ) : null}
              {showDispatchPrimary ? (
                <ErpLinkButton
                  href={`/inventory/movements/delivery-orders/create?so_id=${order.id}`}
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  className="gap-1.5"
                >
                  <Truck className="size-3.5" aria-hidden />
                  <span>Dispatch DO</span>
                </ErpLinkButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for sales order ${order.so_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                />
              ) : null}
            </>
          ) : null
        }
        topBand={
          order?.trace ? (
            <ErpDocumentTraceWidget trace={order.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          order ? (
            <ErpSplitFormCanvas>
              <SalesOrderDetailOverviewSection order={order} />
              <SalesOrderDetailLinesSection order={order} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          order ? (
            <SalesOrderDetailSidebar
              order={order}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      />

      <SalesOrderDetailModals vm={vm} />
    </>
  );
}
