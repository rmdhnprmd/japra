import type { StockOpnameDto } from "@japra/api-contract";
import { ClipboardList, Eye, Send, XCircle } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildOpnameRowActionsParams {
  opname: StockOpnameDto;
  lineCount: number;
  canMutate: boolean;
  submitting: boolean;
  onViewDetails: () => void;
  onRequestSubmit: (opname: StockOpnameDto) => void;
  onRequestCancel: (opname: StockOpnameDto) => void;
}

/**
 * Builds the 3-dots (`ErpRowActionMenu`) action items for a Stock Opname session row or card.
 */
export function buildOpnameRowActions({
  opname,
  lineCount,
  canMutate,
  submitting,
  onViewDetails,
  onRequestSubmit,
  onRequestCancel,
}: BuildOpnameRowActionsParams): ErpRowActionItem[] {
  const isEditable = canMutate && opname.status === "IN_PROGRESS";
  const canSubmit = isEditable && lineCount > 0;

  const actions: ErpRowActionItem[] = [
    {
      id: "open",
      label: isEditable ? "Count SKUs" : "View Details",
      icon: isEditable ? ClipboardList : Eye,
      onSelect: onViewDetails,
    },
  ];

  if (canSubmit) {
    actions.push({
      id: "submit",
      label: "Submit for approval",
      icon: Send,
      tone: "accent",
      disabled: submitting,
      onSelect: () => onRequestSubmit(opname),
    });
  }

  if (isEditable) {
    actions.push({
      id: "cancel",
      label: "Cancel opname",
      icon: XCircle,
      tone: "danger",
      disabled: submitting,
      onSelect: () => onRequestCancel(opname),
    });
  }

  return actions;
}
