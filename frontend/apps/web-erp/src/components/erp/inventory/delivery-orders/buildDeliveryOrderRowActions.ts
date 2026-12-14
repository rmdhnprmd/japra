import type { DeliveryOrderDto } from "@japra/api-contract";
import { Copy, Download, Eye, FileText, List, Package, Printer, Truck } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { copyTextWithToast } from "@/components/erp/shared/utils/copyTextWithToast";
import { canUpdateDeliveryOrderLogistics } from "./deliveryOrderUtils";

interface BuildDeliveryOrderRowActionsOptions {
  order: DeliveryOrderDto;
  canUpdateLogistics?: boolean;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
  onViewDetails?: () => void;
  onOpenSalesOrder?: () => void;
  onViewProduct?: () => void;
  isExpanded?: boolean;
  onToggleLines?: () => void;
}

/**
 * Shared 3-dots overflow action list for Desktop DeliveryOrderTable rows and
 * Mobile DeliveryOrderCard items.
 */
export function buildDeliveryOrderRowActions({
  order,
  canUpdateLogistics = false,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
  onViewDetails,
  onOpenSalesOrder,
  onViewProduct,
  isExpanded = false,
  onToggleLines,
}: BuildDeliveryOrderRowActionsOptions): ErpRowActionItem[] {
  const hasTracking = Boolean(order.tracking_number?.trim());

  return [
    ...(onViewDetails
      ? [
          {
            id: "view-details",
            label: "View Details",
            icon: Eye,
            onSelect: onViewDetails,
          },
        ]
      : []),
    ...(onPrintDocument
      ? [
          {
            id: "print-delivery-order",
            label: "Print Delivery Order",
            icon: Printer,
            onSelect: () => onPrintDocument(order),
          },
        ]
      : []),
    ...(onDownloadPdf
      ? [
          {
            id: "download-pdf",
            label: "Download PDF",
            icon: Download,
            onSelect: () => onDownloadPdf(order),
          },
        ]
      : []),
    ...(canUpdateLogistics &&
    onEditLogistics &&
    canUpdateDeliveryOrderLogistics(order)
      ? [
          {
            id: "edit-logistics",
            label: hasTracking ? "Update Tracking" : "Add Tracking",
            icon: Truck,
            onSelect: () => onEditLogistics(order),
          },
        ]
      : []),
    ...(onOpenSalesOrder
      ? [
          {
            id: "sales-order",
            label: "Open Sales Order",
            icon: FileText,
            onSelect: onOpenSalesOrder,
          },
        ]
      : []),
    ...(onViewProduct
      ? [
          {
            id: "product",
            label: "View Product",
            icon: Package,
            onSelect: onViewProduct,
          },
        ]
      : []),
    ...(onToggleLines
      ? [
          {
            id: "toggle-lines",
            label: isExpanded ? "Hide line breakdown" : "Show line breakdown",
            icon: List,
            onSelect: onToggleLines,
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
              void copyTextWithToast(order.tracking_number ?? "", "Tracking number"),
          },
        ]
      : []),
  ];
}
