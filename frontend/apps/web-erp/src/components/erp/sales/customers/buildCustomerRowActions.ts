import type { CustomerDto } from "@japra/api-contract";
import { CreditCard, FileText, Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildCustomerRowActionsParams {
  customer: CustomerDto;
  canMutate: boolean;
  submitting: boolean;
  onOpenDetails: (customer: CustomerDto) => void;
  onEditCustomer: (customer: CustomerDto) => void;
  onProposeLimit: (customer: CustomerDto) => void;
  onDeleteCustomer: (customer: CustomerDto) => void;
  onRestoreCustomer?: (customer: CustomerDto) => void;
}

export function buildCustomerRowActions({
  customer,
  canMutate,
  submitting,
  onOpenDetails,
  onEditCustomer,
  onProposeLimit,
  onDeleteCustomer,
  onRestoreCustomer,
}: BuildCustomerRowActionsParams): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [
    {
      id: "details",
      label: "Open details",
      icon: FileText,
      onSelect: () => onOpenDetails(customer),
    },
  ];

  if (customer.deleted_at) {
    if (canMutate && onRestoreCustomer) {
      actions.push({
        id: "restore",
        label: "Restore customer",
        icon: RotateCcw,
        disabled: submitting,
        onSelect: () => onRestoreCustomer(customer),
      });
    }
    return actions;
  }

  if (canMutate) {
    actions.push(
      {
        id: "edit",
        label: "Edit customer",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditCustomer(customer),
      },
      {
        id: "propose-limit",
        label: "Propose limit",
        icon: CreditCard,
        disabled: submitting,
        onSelect: () => onProposeLimit(customer),
      },
      {
        id: "delete",
        label: "Delete customer",
        icon: Trash2,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onDeleteCustomer(customer),
      },
    );
  }

  return actions;
}
