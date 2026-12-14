"use client";

import type { StockOpnameDto } from "@japra/api-contract";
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
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import {
  type OpnameSessionMetrics,
  resolveOpnameStatusTone,
} from "./opnameUtils";

function buildOpnameAuditEntries(opname: StockOpnameDto): ErpDocumentAuditEntry[] {
  const entries: ErpDocumentAuditEntry[] = [];

  if (opname.started_at) {
    entries.push({
      label: "Session Started",
      actor: opname.created_by_name?.trim() || "Warehouse Staff",
      timestamp: opname.started_at,
    });
  }

  if (opname.submitted_at) {
    entries.push({
      label: "Submitted for Approval",
      actor: opname.created_by_name?.trim() || "Warehouse Staff",
      timestamp: opname.submitted_at,
    });
  }

  if (opname.status === "APPROVED") {
    entries.push({
      label: "Approved & OPNAME_ADJ Posted",
      actor: opname.approved_by_name?.trim() || "Branch Manager",
      timestamp: opname.approved_at ?? opname.decided_at ?? undefined,
    });
  } else if (opname.status === "REJECTED") {
    entries.push({
      label: "Session Rejected",
      actor: opname.approved_by_name?.trim() || "Reviewer",
      timestamp: opname.decided_at ?? undefined,
    });
  } else if (opname.status === "CANCELLED") {
    entries.push({
      label: "Session Cancelled",
      actor: opname.created_by_name?.trim() || "Warehouse Staff",
    });
  }

  return entries;
}

/**
 * Right-hand sticky dossier rail for the Stock Opname detail view.
 */
export function OpnameDetailSidebar({
  opname,
  summary,
}: {
  opname: StockOpnameDto;
  summary: OpnameSessionMetrics;
}) {
  const isMutedImpact =
    opname.status === "CANCELLED" || opname.status === "REJECTED";
  const totalTone = isMutedImpact
    ? "muted"
    : summary.netVarianceValue < 0
      ? "danger"
      : "default";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "SKUs Counted",
      value: formatGroupedNumber(summary.lineCount),
      mono: true,
    },
    {
      label: "Discrepancies",
      value: formatGroupedNumber(summary.discrepancyCount),
      mono: true,
      tone: summary.discrepancyCount > 0 ? "danger" : "muted",
    },
    {
      label: "Gross Abs. Variance",
      value: formatIdr(summary.absVarianceValue),
      mono: true,
      tone: summary.absVarianceValue > 0 ? "default" : "muted",
    },
  ];

  const statItems: ErpDetailStatItem[] = [
    { label: "Matched", value: formatGroupedNumber(summary.matchedCount) },
    {
      label: "Surplus",
      value: (
        <span
          className={
            summary.surplusCount > 0
              ? "text-[var(--tint-ink-mint)]"
              : "text-muted"
          }
        >
          {formatGroupedNumber(summary.surplusCount)}
        </span>
      ),
    },
    {
      label: "Shrinkage",
      value: (
        <span
          className={
            summary.shrinkageCount > 0 ? "text-danger-ink" : "text-muted"
          }
        >
          {formatGroupedNumber(summary.shrinkageCount)}
        </span>
      ),
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    { label: "Opname No.", value: opname.opname_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge
          tone={resolveOpnameStatusTone(opname.status)}
          mono={false}
        >
          {formatEnumLabel(opname.status)}
        </ErpStatusBadge>
      ),
    },
    { label: "Branch", value: opname.branch_name ?? "—" },
  ];

  if (opname.branch_unit_name) {
    specRows.push({
      label: "Business Unit",
      value: opname.branch_unit_name,
    });
  }

  specRows.push({
    label: "Auditor",
    value: opname.created_by_name ?? "Staff",
  });

  if (opname.approved_by_name) {
    specRows.push({
      label: "Approved By",
      value: opname.approved_by_name,
    });
  }

  const auditEntries = buildOpnameAuditEntries(opname);

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Net Variance Impact"
          total={summary.netVarianceValue}
          totalTone={totalTone}
          summaryText={`${formatGroupedNumber(summary.lineCount)} ${
            summary.lineCount === 1 ? "SKU" : "SKUs"
          } · ${formatGroupedNumber(summary.discrepancyCount)} with variance`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Count Breakdown">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Session Details">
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
