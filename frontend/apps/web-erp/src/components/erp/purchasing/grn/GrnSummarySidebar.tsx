"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { PackageCheck, ShieldCheck } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import type { GrnSummary } from "./createGrnFormUtils";

interface GrnSummarySidebarProps {
  selectedPo: PurchaseOrderDto | null;
  deliveryNo: string;
  summary: GrnSummary;
  submitting: boolean;
}

/**
 * Right-hand sticky Quiet Luxury receiving summary rail for the GRN create sheet.
 */
export function GrnSummarySidebar({
  selectedPo,
  deliveryNo,
  summary,
  submitting,
}: GrnSummarySidebarProps) {
  const hasQty = summary.totalGood + summary.totalDamaged > 0;
  const ready = Boolean(selectedPo) && hasQty && !summary.hasOverReceive;
  const draftText = !selectedPo
    ? "Select PO"
    : summary.hasOverReceive
      ? "Over-receive error"
      : "Enter quantities";

  const itemsSummary = selectedPo
    ? `${summary.inspectedLines}/${selectedPo.lines.length} SKU inspected`
    : "No PO selected";

  return (
    <ErpDocumentSummaryRail
      title="Receiving Summary"
      statusLabel="Stock & valuation update as you inspect items"
      ready={ready}
      readyText="Ready to post"
      draftText={draftText}
      totalLabel="Est. Intake Value"
      totals={{
        subtotal: summary.estimatedValue,
        discount: 0,
        tax: 0,
        total: summary.estimatedValue,
      }}
      itemsSummary={itemsSummary}
      breakdownRows={[
        {
          label: "Accepted Good Qty",
          value: formatGroupedNumber(summary.totalGood),
          tone: summary.totalGood > 0 ? "default" : "muted",
        },
        {
          label: "Damaged / RTV Qty",
          value: formatGroupedNumber(summary.totalDamaged),
          tone: summary.totalDamaged > 0 ? "warning" : "muted",
        },
      ]}
      rows={[
        {
          label: "Purchase Order",
          mono: true,
          value: selectedPo ? selectedPo.po_number : "Not selected",
        },
        {
          label: "Supplier",
          value: selectedPo?.supplier_name ?? "—",
          avatar: selectedPo?.supplier_name
            ? { src: selectedPo.supplier_avatar_data_url, name: selectedPo.supplier_name }
            : undefined,
        },
        {
          label: "Receiving Branch",
          value: selectedPo?.branch_name ?? "—",
        },
        {
          label: "Delivery Note",
          mono: true,
          value: deliveryNo.trim() || "—",
        },
        {
          label: "On post",
          value: "Stock & GL Journal",
        },
      ]}
      governance={{
        icon: ShieldCheck,
        title: "SoD & PSAK 202 Guard",
        description: (
          <>
            The PO creator cannot record a GRN for the same order (anti-self-GRN). Posting
            automatically updates Moving Average stock and posts the GRN Clearing GL journal.
          </>
        ),
      }}
      canSubmit={ready}
      submitting={submitting}
      primaryAction={{
        icon: PackageCheck,
        label: "Post GRN & Update Stock",
        pendingLabel: "Posting GRN...",
        isPending: submitting,
      }}
      cancelHref="/purchasing/grn"
      cancelLabel="Cancel & Return to GRNs"
    />
  );
}
