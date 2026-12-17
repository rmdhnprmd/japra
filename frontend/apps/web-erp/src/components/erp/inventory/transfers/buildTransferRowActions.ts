import type { BranchTransferDto } from "@japra/api-contract";
import { Download, Eye, List, Package, PackageCheck, Printer, Send, X } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildTransferRowActionsParams {
  transfer: BranchTransferDto;
  canDispatch: boolean;
  canReceive: boolean;
  isReceiving: boolean;
  isExpanded?: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  onDispatch: () => void;
  onToggleReceive: () => void;
  onToggleExpand?: () => void;
  onViewDetails?: () => void;
  onPreviewPrint?: () => void;
  onDownloadPdf?: () => void;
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
  downloadingPdf = false,
  onDispatch,
  onToggleReceive,
  onToggleExpand,
  onViewDetails,
  onPreviewPrint,
  onDownloadPdf,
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

  if (onPreviewPrint) {
    actions.push({
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: onPreviewPrint,
    });
  }

  if (onDownloadPdf) {
    actions.push({
      id: "download-pdf",
      label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || downloadingPdf,
      onSelect: onDownloadPdf,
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
