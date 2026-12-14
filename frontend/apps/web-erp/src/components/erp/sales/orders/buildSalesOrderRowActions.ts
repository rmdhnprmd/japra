import type { SalesOrderDto } from "@japra/api-contract";
import { AlertTriangle, Ban, Download, Pencil, Printer, Receipt, Send, Truck, Wallet } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { resolveSalesOrderPrintLabel } from "./salesOrderUtils";

interface BuildSalesOrderRowActionsParams {
  order: SalesOrderDto;
  canMutate: boolean;
  canDispatch: boolean;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  submitting: boolean;
  isDownloading: boolean;
  overridePendingSoId: string | null;
  onEditOrder: (order: SalesOrderDto) => void;
  onCancelOrder: (order: SalesOrderDto) => void;
  onPrintOrder: (order: SalesOrderDto) => void;
  onDownloadPdf: (order: SalesOrderDto) => void;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
  onDispatchDo: (order: SalesOrderDto) => void;
  onCreateInvoice: (order: SalesOrderDto) => void;
  onRecordDeposit: (order: SalesOrderDto) => void;
}

export function buildSalesOrderRowActions({
  order: so,
  canMutate,
  canDispatch,
  canCreateInvoice,
  canVerifyAr,
  submitting,
  isDownloading,
  overridePendingSoId,
  onEditOrder,
  onCancelOrder,
  onPrintOrder,
  onDownloadPdf,
  onSubmitOrder,
  onDispatchDo,
  onCreateInvoice,
  onRecordDeposit,
}: BuildSalesOrderRowActionsParams): ErpRowActionItem[] {
  const isDraft = so.status === "DRAFT";
  const isDispatchable = so.status === "CONFIRMED" || so.status === "PARTIALLY_DELIVERED";
  const isInvoiceable =
    so.status === "CONFIRMED" || so.status === "PARTIALLY_DELIVERED" || so.status === "DELIVERED";

  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: resolveSalesOrderPrintLabel(so.status),
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPrintOrder(so),
    },
    {
      id: "download",
      label: isDownloading ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || isDownloading,
      onSelect: () => onDownloadPdf(so),
    },
  ];

  if (canMutate && isDraft) {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditOrder(so),
      },
      {
        id: "submit",
        label: "Submit Order",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onSubmitOrder(so.id, false);
        },
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelOrder(so),
      },
    );

    if (overridePendingSoId === so.id) {
      actions.push({
        id: "escalate-override",
        label: "Escalate Credit Override",
        icon: AlertTriangle,
        tone: "danger",
        disabled: submitting,
        onSelect: () => {
          void onSubmitOrder(so.id, true);
        },
      });
    }
  }

  if (canDispatch && isDispatchable) {
    actions.push({
      id: "dispatch-do",
      label: "Dispatch DO",
      icon: Truck,
      tone: "accent",
      onSelect: () => onDispatchDo(so),
    });
  }

  if (canCreateInvoice && isInvoiceable) {
    actions.push({
      id: "create-invoice",
      label: "Create Invoice",
      icon: Receipt,
      tone: "accent",
      onSelect: () => onCreateInvoice(so),
    });
  }

  if (canVerifyAr && !["DRAFT", "CANCELLED", "PAID"].includes(so.status)) {
    actions.push({
      id: "record-deposit",
      label: "Record Deposit (DP)",
      icon: Wallet,
      onSelect: () => onRecordDeposit(so),
    });
  }

  return actions;
}
