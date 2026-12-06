import type { SalesOrderDto } from "@japra/api-contract";
import { AlertTriangle, Ban, Pencil, Printer, Send } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { resolveSalesOrderPrintLabel } from "./salesOrderUtils";

interface BuildSalesOrderRowActionsParams {
  order: SalesOrderDto;
  canMutate: boolean;
  submitting: boolean;
  overridePendingSoId: string | null;
  onEditOrder: (order: SalesOrderDto) => void;
  onCancelOrder: (order: SalesOrderDto) => void;
  onPrintOrder: (order: SalesOrderDto) => void;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
}

export function buildSalesOrderRowActions({
  order: so,
  canMutate,
  submitting,
  overridePendingSoId,
  onEditOrder,
  onCancelOrder,
  onPrintOrder,
  onSubmitOrder,
}: BuildSalesOrderRowActionsParams): ErpRowActionItem[] {
  const isDraft = so.status === "DRAFT";
  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: resolveSalesOrderPrintLabel(so.status),
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPrintOrder(so),
    },
  ];

  if (!canMutate || !isDraft) {
    return actions;
  }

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

  return actions;
}
