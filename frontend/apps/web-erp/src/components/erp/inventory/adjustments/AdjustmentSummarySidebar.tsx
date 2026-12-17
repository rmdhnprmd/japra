"use client";

import type { StockAdjustmentReasonCode } from "@japra/api-contract";
import { ClipboardCheck, Save, Send } from "lucide-react";
import {
  ErpDocumentSummaryRail,
  type ErpDocumentSummaryBreakdownRow,
  type ErpDocumentSummarySpecRow,
} from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import { ErpSwitchField } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatDateId, formatGroupedNumber } from "@/lib/workspace/formatters";
import { formatSignedQtyDelta, resolveReasonMeta } from "./adjustmentUtils";
import type { AdjustmentSummary } from "./createAdjustmentFormUtils";

interface AdjustmentSummarySidebarProps {
  branch: EffectiveBranchInfo | null;
  adjustmentDate: string;
  reasonCode: StockAdjustmentReasonCode;
  lineCount: number;
  summary: AdjustmentSummary;
  submitAfterCreate: boolean;
  onSubmitAfterCreateChange: (checked: boolean) => void;
  submitting: boolean;
}

/**
 * Right-hand sticky Quiet Luxury summary rail for the Stock Adjustment create sheet.
 */
export function AdjustmentSummarySidebar({
  branch,
  adjustmentDate,
  reasonCode,
  lineCount,
  summary,
  submitAfterCreate,
  onSubmitAfterCreateChange,
  submitting,
}: AdjustmentSummarySidebarProps) {
  const reasonMeta = resolveReasonMeta(reasonCode);

  let ready = false;
  let draftText = "Complete items";

  if (!branch) {
    draftText = "Select branch";
  } else if (!adjustmentDate.trim()) {
    draftText = "Set date";
  } else if (summary.hasInsufficientStock) {
    draftText = "Exceeds stock";
  } else if (summary.validCount > 0 && summary.validCount === lineCount) {
    ready = true;
  }

  const breakdownRows: ErpDocumentSummaryBreakdownRow[] = [
    {
      label: "Valid Lines",
      value: `${summary.validCount}/${lineCount} ready`,
      tone:
        summary.validCount === lineCount && lineCount > 0 ? "default" : "muted",
    },
    {
      label: "Net Qty Delta",
      value: formatSignedQtyDelta(summary.signedTotalQty),
      tone:
        summary.signedTotalQty > 0
          ? "positive"
          : summary.signedTotalQty < 0
            ? "warning"
            : "muted",
    },
  ];
  if (summary.hasInsufficientStock) {
    breakdownRows.push({
      label: "Stock Guard",
      value: "Exceeds on-hand",
      tone: "warning",
    });
  }

  const rows: ErpDocumentSummarySpecRow[] = [
    {
      label: "Branch",
      value: branch ? branch.name : "—",
    },
    {
      label: "Date",
      value: formatDateId(adjustmentDate, adjustmentDate || "—"),
      mono: true,
    },
    {
      label: "Reason",
      value: reasonMeta.label,
    },
    {
      label: "Direction",
      value: reasonMeta.direction === "positive" ? "Inbound (+)" : "Write-Off (−)",
    },
  ];

  const itemsSummary = `${summary.selectedSkuCount} ${
    summary.selectedSkuCount === 1 ? "SKU" : "SKUs"
  } · ${formatGroupedNumber(summary.totalAbsQty)} ${
    summary.totalAbsQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Adjustment Summary"
      statusLabel="GL valuation updates live using branch Moving Average Cost"
      ready={ready}
      readyText={submitAfterCreate ? "Ready to submit" : "Ready to save"}
      draftText={draftText}
      totalLabel="Est. Value Impact"
      totals={{
        subtotal: summary.estimatedImpact,
        discount: 0,
        tax: 0,
        total: summary.estimatedImpact,
      }}
      breakdownRows={breakdownRows}
      itemsSummary={itemsSummary}
      rows={rows}
      extraContent={
        <ErpSwitchField
          id="adj-submit-after-create"
          label="Submit directly for approval"
          description="Send straight to the Approval Inbox after saving instead of keeping as Draft."
          checked={submitAfterCreate}
          onCheckedChange={onSubmitAfterCreateChange}
          disabled={submitting}
        />
      }
      governance={{
        icon: ClipboardCheck,
        title: "Approval & Perpetual GL",
        description: (
          <>
            Draft adjustments remain editable until submitted to the{" "}
            <code className="font-mono">Approval Inbox</code>. Approval posts{" "}
            <code className="font-mono">STOCK_ADJ</code> stock &amp; GL entries
            automatically.
          </>
        ),
      }}
      primaryAction={{
        icon: submitAfterCreate ? Send : Save,
        label: submitAfterCreate
          ? "Save & Submit Adjustment"
          : "Save Draft Adjustment",
        pendingLabel: submitAfterCreate ? "Submitting..." : "Saving...",
        isPending: submitting,
      }}
      canSubmit={ready}
      submitting={submitting}
      cancelHref="/inventory/adjustments"
      cancelLabel="Cancel & Return to Adjustments"
    />
  );
}
