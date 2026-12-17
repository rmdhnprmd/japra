"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
  type ErpDetailStatItem,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import {
  formatSignedQtyDelta,
  resolveAdjustmentStatusTone,
  resolveReasonMeta,
  type AdjustmentDetailSummary,
} from "./adjustmentUtils";

function buildAuditEntries(adj: StockAdjustmentDto): ErpDocumentAuditEntry[] {
  const entries: ErpDocumentAuditEntry[] = [];
  const decisionNote = adj.decision_notes?.trim() || null;

  if (adj.created_at) {
    entries.push({
      label: "Draft Created",
      actor: adj.created_by_name?.trim() || "Warehouse Staff",
      timestamp: adj.created_at,
    });
  }

  if (adj.submitted_at) {
    entries.push({
      label: "Submitted for Approval",
      actor: adj.created_by_name?.trim() || "Warehouse Staff",
      timestamp: adj.submitted_at,
    });
  }

  if (adj.status === "APPROVED") {
    entries.push({
      label: "Approved & STOCK_ADJ Posted",
      actor: adj.approved_by_name?.trim() || "Approver",
      timestamp: adj.approved_at ?? undefined,
      note: decisionNote,
    });
  } else if (adj.status === "CANCELLED") {
    entries.push({
      label: "Draft Cancelled",
      actor:
        adj.approved_by_name?.trim() ||
        adj.created_by_name?.trim() ||
        "Warehouse Staff",
      timestamp: adj.cancelled_at ?? undefined,
      note: decisionNote,
    });
  }

  return entries;
}

/**
 * Right-hand sticky dossier rail for the Stock Adjustment detail view.
 */
export function AdjustmentDetailSidebar({
  adjustment,
  summary,
}: {
  adjustment: StockAdjustmentDto;
  summary: AdjustmentDetailSummary;
}) {
  const reasonMeta = resolveReasonMeta(adjustment.reason_code);
  const isCancelled = adjustment.status === "CANCELLED";
  const skuWord = summary.lineCount === 1 ? "SKU" : "SKUs";

  const totalTone = isCancelled
    ? "muted"
    : adjustment.total_value_impact < 0
      ? "danger"
      : "default";

  const netQtyTone: ErpDetailSpecRow["tone"] =
    summary.netQtyDelta > 0.0001
      ? "positive"
      : summary.netQtyDelta < -0.0001
        ? "danger"
        : "muted";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "SKUs Adjusted",
      value: formatGroupedNumber(summary.lineCount),
      mono: true,
    },
    {
      label: "Net Qty Delta",
      value: `${formatSignedQtyDelta(summary.netQtyDelta)} ${summary.uomLabel}`,
      mono: true,
      tone: netQtyTone,
    },
    {
      label: "Gross Abs. Impact",
      value: formatIdr(summary.absValueImpact),
      mono: true,
      tone: summary.absValueImpact > 0 ? "default" : "muted",
    },
  ];

  const statItems: ErpDetailStatItem[] = [
    { label: "SKUs", value: formatGroupedNumber(summary.lineCount) },
    {
      label: "Added",
      value: (
        <span
          className={
            summary.totalAddedQty > 0
              ? "text-[var(--tint-ink-mint)]"
              : "text-muted"
          }
        >
          {formatGroupedNumber(summary.totalAddedQty)}
        </span>
      ),
    },
    {
      label: "Reduced",
      value: (
        <span
          className={
            summary.totalReducedQty > 0 ? "text-danger-ink" : "text-muted"
          }
        >
          {formatGroupedNumber(summary.totalReducedQty)}
        </span>
      ),
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Adjustment No.",
      value: adjustment.adjustment_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge
          tone={resolveAdjustmentStatusTone(adjustment.status)}
          mono={false}
        >
          {formatEnumLabel(adjustment.status)}
        </ErpStatusBadge>
      ),
    },
    { label: "Reason", value: reasonMeta.label },
    { label: "Branch", value: adjustment.branch_name ?? "—" },
  ];

  if (adjustment.branch_unit_name) {
    specRows.push({
      label: "Business Unit",
      value: adjustment.branch_unit_name,
    });
  }

  specRows.push(
    {
      label: "Adjustment Date",
      value: formatDateId(adjustment.adjustment_date, "—"),
      mono: true,
    },
    {
      label: "Prepared By",
      value: adjustment.created_by_name?.trim() || "Warehouse Staff",
    },
  );

  if (adjustment.approved_by_name) {
    specRows.push({
      label: "Approved By",
      value: adjustment.approved_by_name,
    });
  }

  if (adjustment.approval_item_id) {
    specRows.push({
      label: "Approval Item",
      value: (
        <Link
          href={`/approvals/${adjustment.approval_item_id}`}
          className="text-accent hover:underline"
        >
          View Approval
        </Link>
      ),
    });
  }

  const auditEntries = buildAuditEntries(adjustment);

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={isCancelled ? "Cancelled Impact" : "Total Value Impact"}
          total={adjustment.total_value_impact}
          totalTone={totalTone}
          summaryText={`${formatGroupedNumber(summary.lineCount)} ${skuWord} · ${reasonMeta.label}`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Movement Breakdown">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      {auditEntries.length > 0 ? (
        <ErpDetailRailSection>
          <ErpDocumentAuditCard variant="sheet" entries={auditEntries} />
        </ErpDetailRailSection>
      ) : null}
    </ErpDetailRail>
  );
}
