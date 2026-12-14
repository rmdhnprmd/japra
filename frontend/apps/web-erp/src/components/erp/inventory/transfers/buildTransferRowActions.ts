import type { BranchTransferDto } from "@japra/api-contract";
import { Eye, List, Package, PackageCheck, Send, X } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildTransferRowActionsParams {
  transfer: BranchTransferDto;
  canDispatch: boolean;
  canReceive: boolean;
  isReceiving: boolean;
  isExpanded?: boolean;
  submitting: boolean;
  onDispatch: () => void;
  onToggleReceive: () => void;
  onToggleExpand?: () => void;
  onViewDetails?: () => void;
  onViewProduct?: () => void;
}

/**
 * Builds the 3-dots (`ErpRowActionMenu`) action items for a Branch Transfer row or mobile card.
 */
export function buildTransferRowActions({
  transfer,
  canDispatch,
  canReceive,
  isReceiving,
  isExpanded = false,
  submitting,
  onDispatch,
  onToggleReceive,
  onToggleExpand,
  onViewDetails,
  onViewProduct,
}: BuildTransferRowActionsParams): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [];

  if (onViewDetails) {
    actions.push({
      id: "view-details",
      label: "View Details",
      icon: Eye,
      onSelect: onViewDetails,
    });
  }

  if (onToggleExpand && transfer.lines.length > 0) {
    actions.push({
      id: "toggle-lines",
      label: isExpanded ? "Hide line breakdown" : "Show line breakdown",
      icon: List,
      onSelect: onToggleExpand,
    });
  }

  if (canDispatch) {
    actions.push({
      id: "dispatch",
      label: "Dispatch Transfer",
      icon: Send,
      tone: "accent",
      disabled: submitting,
      onSelect: onDispatch,
    });
  }

  if (canReceive) {
    actions.push({
      id: "receive",
      label: isReceiving ? "Cancel Receive" : "Receive Transfer",
      icon: isReceiving ? X : PackageCheck,
      tone: isReceiving ? "default" : "accent",
      disabled: submitting,
      onSelect: onToggleReceive,
    });
  }

  if (onViewProduct) {
    actions.push({
      id: "view-product",
      label: "View Product",
      icon: Package,
      onSelect: onViewProduct,
    });
  }

  return actions;
}
