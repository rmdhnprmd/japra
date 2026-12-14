"use client";

import { AlertTriangle, Ban, Download, Pencil, Printer, Receipt, Send, Truck, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import type { RefObject } from "react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { resolveSalesOrderPrintLabel } from "./salesOrderUtils";
import type { useSalesOrderDetail } from "./useSalesOrderDetail";

interface SalesOrderDetailHeaderActionsProps {
  vm: ReturnType<typeof useSalesOrderDetail>;
  actionsTriggerRef: RefObject<HTMLButtonElement | null>;
}

export function SalesOrderDetailHeaderActions({
  vm,
  actionsTriggerRef,
}: SalesOrderDetailHeaderActionsProps) {
  const router = useRouter();
  const { order } = vm;
  if (!order) {
    return null;
  }

  const showSubmitPrimary = Boolean(vm.canMutateOrder && order.status === "DRAFT");
  const showInvoicePrimary = Boolean(!showSubmitPrimary && vm.canCreateInvoice && vm.isInvoiceable);
  const showDispatchPrimary = Boolean(
    !showSubmitPrimary && !showInvoicePrimary && vm.canDispatch && vm.isDispatchable,
  );
  const showEscalateOverride = Boolean(showSubmitPrimary && vm.overridePendingSoId === order.id);

  const overflowActions: ErpRowActionItem[] = [
    {
      id: "print",
      label: resolveSalesOrderPrintLabel(order.status),
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(order),
    },
    {
      id: "download",
      label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: vm.submitting || vm.downloadingPdf,
      onSelect: () => void vm.handleDownloadPdf(),
    },
  ];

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

  if (vm.canVerifyAr && !["DRAFT", "CANCELLED", "PAID"].includes(order.status)) {
    overflowActions.push({
      id: "record-deposit",
      label: "Record Deposit (DP)",
      icon: Wallet,
      onSelect: () =>
        router.push(
          `/sales/receipts/create?customer_id=${order.customer_id}&so_id=${order.id}&mode=deposit`,
        ),
    });
  }

  if (!showSubmitPrimary && !showInvoicePrimary && !showDispatchPrimary && overflowActions.length === 0) {
    return null;
  }

  return (
    <>
      {showEscalateOverride ? (
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5 border-danger/40 text-danger hover:bg-danger/5"
          onClick={() => vm.openSubmitModal(order, { escalateOverride: true })}
        >
          <AlertTriangle className="size-3.5" aria-hidden />
          <span>Escalate Credit Override</span>
        </ErpButton>
      ) : null}
      {showSubmitPrimary ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5"
          onClick={() => vm.openSubmitModal(order)}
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
          triggerRef={actionsTriggerRef}
        />
      ) : null}
    </>
  );
}
