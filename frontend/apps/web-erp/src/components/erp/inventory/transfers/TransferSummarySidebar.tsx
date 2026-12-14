"use client";

import { ArrowRightLeft, Truck } from "lucide-react";
import {
  ErpDocumentSummaryRail,
  type ErpDocumentSummaryBreakdownRow,
  type ErpDocumentSummarySpecRow,
} from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import {
  TRANSFER_SCOPE_LABELS,
  type TransferDestinationOption,
  type TransferScope,
  type TransferSummary,
} from "./useCreateTransferForm";

interface TransferSummarySidebarProps {
  originBranch: EffectiveBranchInfo | null;
  selectedDestination: TransferDestinationOption | null;
  scope: TransferScope;
  isCrossUnit: boolean;
  bapKey: string;
  lineCount: number;
  summary: TransferSummary;
  canSubmit: boolean;
  submitting: boolean;
}

/**
 * Right-hand sticky Quiet Luxury summary rail for the Branch Transfer create sheet.
 */
export function TransferSummarySidebar({
  originBranch,
  selectedDestination,
  scope,
  isCrossUnit,
  bapKey,
  lineCount,
  summary,
  canSubmit,
  submitting,
}: TransferSummarySidebarProps) {
  let ready = false;
  let draftText = "Complete items";

  if (!originBranch) {
    draftText = "Select origin";
  } else if (!selectedDestination) {
    draftText = "Select destination";
  } else if (isCrossUnit && scope === "INTERNAL_UNIT") {
    draftText = "Update scope";
  } else if (scope === "EMERGENCY_RELOCATION" && !bapKey.trim()) {
    draftText = "Enter BAP key";
  } else if (summary.validLineCount > 0 && summary.validLineCount === lineCount) {
    ready = true;
  }

  const breakdownRows: ErpDocumentSummaryBreakdownRow[] = [
    { label: "Markup Policy", value: "0% (Origin MAC)", tone: "muted" },
    {
      label: "Transfer Lines",
      value: `${summary.validLineCount}/${lineCount} ready`,
      tone: summary.validLineCount === lineCount && lineCount > 0 ? "default" : "muted",
    },
  ];
  if (summary.hasStockShortfall) {
    breakdownRows.push({
      label: "Origin Stock",
      value: "Exceeds available",
      tone: "warning",
    });
  }

  const rows: ErpDocumentSummarySpecRow[] = [
    {
      label: "Origin",
      value: originBranch ? originBranch.name : "—",
    },
    {
      label: "Destination",
      value: selectedDestination ? selectedDestination.name : "Not selected",
    },
    {
      label: "Route",
      value:
        originBranch && selectedDestination
          ? isCrossUnit
            ? "Cross-Unit"
            : "Same Business Unit"
          : "—",
    },
    {
      label: "Scope",
      value: TRANSFER_SCOPE_LABELS[scope],
    },
  ];
  if (scope === "EMERGENCY_RELOCATION") {
    rows.push({
      label: "BAP Ref.",
      value: bapKey.trim() || "—",
      mono: true,
    });
  }

  const itemsSummary = `${summary.selectedSkuCount} ${
    summary.selectedSkuCount === 1 ? "SKU" : "SKUs"
  } · ${formatGroupedNumber(summary.totalQty)} ${
    summary.totalQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Transfer Summary"
      statusLabel="Clearing valuation updates live at 0% origin Moving Average Cost"
      ready={ready}
      readyText="Ready to create"
      draftText={draftText}
      totalLabel="Est. Clearing Value"
      totals={{
        subtotal: summary.estimatedValue,
        discount: 0,
        tax: 0,
        total: summary.estimatedValue,
      }}
      itemsSummary={itemsSummary}
      breakdownRows={breakdownRows}
      rows={rows}
      governance={{
        icon: Truck,
        title: "Transfer Flow & Clearing",
        description: (
          <>
            <code className="font-mono">INTERNAL_UNIT</code> transfers start as Draft and are
            ready to dispatch. Inter-unit and emergency transfers route to the{" "}
            <code className="font-mono">Approval Inbox</code> first, clearing at 0% markup via Due
            From / Due To accounts.
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: ArrowRightLeft,
        label: "Create Transfer",
        pendingLabel: "Creating Transfer...",
        isPending: submitting,
      }}
      cancelHref="/inventory/transfers"
      cancelLabel="Cancel & Return to Transfers"
    />
  );
}
