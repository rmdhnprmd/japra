"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { ShieldCheck, Truck } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import {
  DELIVERY_RESOLUTION_LABELS,
  type DeliveryOrderSummary,
  type DeliveryResolutionMode,
} from "./useCreateDeliveryOrderForm";

interface DeliveryOrderSummarySidebarProps {
  selectedSo: SalesOrderDto | null;
  deliverableLineCount: number;
  resolutionMode: DeliveryResolutionMode;
  courier: string;
  trackingNo: string;
  summary: DeliveryOrderSummary;
  isSameMaker: boolean;
  submitting: boolean;
}

/**
 * Right-hand sticky Quiet Luxury dispatch summary rail for the Delivery Order create sheet.
 */
export function DeliveryOrderSummarySidebar({
  selectedSo,
  deliverableLineCount,
  resolutionMode,
  courier,
  trackingNo,
  summary,
  isSameMaker,
  submitting,
}: DeliveryOrderSummarySidebarProps) {
  const canSubmit =
    Boolean(selectedSo) && summary.selectedLineCount > 0 && !summary.hasOverDispatch;
  const ready = canSubmit && !isSameMaker;
  const draftText = !selectedSo
    ? "Select SO"
    : isSameMaker
      ? "SoD blocked"
      : summary.hasOverDispatch
        ? "Over-dispatch error"
        : "Enter quantities";

  const itemsSummary = selectedSo
    ? `${summary.selectedLineCount}/${deliverableLineCount} SKU selected`
    : "No sales order selected";

  return (
    <ErpDocumentSummaryRail
      title="Dispatch Summary"
      statusLabel="Stock & COGS update as you allocate dispatch quantities"
      ready={ready}
      readyText="Ready to dispatch"
      draftText={draftText}
      totalLabel="Est. Dispatch Value"
      totals={{
        subtotal: summary.estimatedValue,
        discount: 0,
        tax: 0,
        total: summary.estimatedValue,
      }}
      itemsSummary={itemsSummary}
      breakdownRows={[
        {
          label: "Total Dispatch Qty",
          value: formatGroupedNumber(summary.totalDispatchQty),
          tone: summary.totalDispatchQty > 0 ? "default" : "muted",
        },
        {
          label: "Remaining Open Qty",
          value: formatGroupedNumber(summary.totalRemainingAfter),
          tone: selectedSo && summary.totalRemainingAfter > 0 ? "warning" : "muted",
        },
      ]}
      rows={[
        {
          label: "Sales Order",
          mono: true,
          value: selectedSo ? selectedSo.so_number : "Not selected",
        },
        {
          label: "Customer",
          value: selectedSo?.customer_name ?? "—",
          avatar: selectedSo?.customer_name
            ? { src: selectedSo.customer_avatar_data_url, name: selectedSo.customer_name }
            : undefined,
        },
        {
          label: "Customer PIC",
          value: selectedSo?.customer_pic_name?.trim() || "—",
        },
        {
          label: "Dispatch Branch",
          value: selectedSo?.branch_name ?? "—",
        },
        {
          label: "OOS Handling",
          value: DELIVERY_RESOLUTION_LABELS[resolutionMode],
        },
        {
          label: "Courier",
          value: courier.trim() || "—",
        },
        {
          label: "Tracking No.",
          mono: true,
          value: trackingNo.trim() || "—",
        },
      ]}
      extraContent={
        isSameMaker ? (
          <ErpCallout tone="danger" size="sm" role="alert">
            You created this sales order. The server blocks self-dispatch under the
            anti-self-dispatch SoD policy.
          </ErpCallout>
        ) : null
      }
      governance={{
        icon: ShieldCheck,
        title: "SoD & PSAK 202 Guard",
        description: (
          <>
            The sales order creator cannot dispatch a DO for the same order. Dispatch
            automatically deducts Moving Average stock, records a{" "}
            <code className="font-mono">SALES_DO</code> ledger entry, and posts the COGS journal
            (5101 → 1130).
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: Truck,
        label: "Dispatch Delivery Order",
        pendingLabel: "Dispatching...",
        isPending: submitting,
      }}
      cancelHref="/inventory/movements?tab=delivery-orders"
      cancelLabel="Cancel & Return to Delivery Orders"
    />
  );
}
