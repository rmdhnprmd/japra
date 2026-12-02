import type { SalesOrderDto } from "@japra/api-contract";
import { AlertTriangle, Pencil, Send } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildSalesOrderRowActionsParams {
  order: SalesOrderDto;
  canMutate: boolean;
  submitting: boolean;
  overridePendingSoId: string | null;
  onEditOrder: (order: SalesOrderDto) => void;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
}

export function buildSalesOrderRowActions({
  order: so,
  canMutate,
  submitting,
  overridePendingSoId,
  onEditOrder,
  onSubmitOrder,
}: BuildSalesOrderRowActionsParams): ErpRowActionItem[] {
  if (!canMutate || so.status !== "DRAFT") {
    return [];
  }

  const actions: ErpRowActionItem[] = [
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
  ];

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
