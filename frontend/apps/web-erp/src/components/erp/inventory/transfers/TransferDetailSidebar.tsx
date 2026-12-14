"use client";

import type { BranchTransferDto } from "@japra/api-contract";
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
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import {
  resolveTransferStatusTone,
  type TransferSummary,
} from "./transferUtils";

function buildTransferAuditEntries(
  transfer: BranchTransferDto,
): ErpDocumentAuditEntry[] {
  const entries: ErpDocumentAuditEntry[] = [];

  if (transfer.created_at) {
    entries.push({
      label: "Transfer Created",
      actor: transfer.created_by_name?.trim() || "Origin Branch",
      timestamp: transfer.created_at,
    });
  }

  if (transfer.dispatched_at) {
    entries.push({
      label: "Dispatched (Due From Posted)",
      actor: transfer.dispatched_by_name?.trim() || "Origin Warehouse",
      timestamp: transfer.dispatched_at,
    });
  }

  if (transfer.received_at) {
    entries.push({
      label: "Received at Destination",
      actor: transfer.received_by_name?.trim() || "Destination Warehouse",
      timestamp: transfer.received_at,
    });
  }

  if (transfer.resolved_at) {
    entries.push({
      label: "Discrepancy Resolved",
      actor:
        transfer.resolved_by_name?.trim() ||
        transfer.received_by_name?.trim() ||
        "Reviewer",
      timestamp: transfer.resolved_at,
      note: transfer.resolution_notes?.trim() || null,
    });
  }

  return entries;
}

/**
 * Right-hand sticky dossier rail for the Branch Transfer detail view.
 */
export function TransferDetailSidebar({
  transfer,
  summary,
}: {
  transfer: BranchTransferDto;
  summary: TransferSummary;
}) {
  const progressCurrent =
    summary.dispatchedTotal > 0 ? summary.receivedTotal : summary.dispatchedTotal;
  const progressMax = Math.max(
    summary.dispatchedTotal > 0 ? summary.dispatchedTotal : summary.requestedTotal,
    1,
  );
  const completionPct = Math.min(
    100,
    Math.round((progressCurrent / progressMax) * 100),
  );
  const progressTone = summary.hasDiscrepancy
    ? "danger"
    : transfer.status === "RECEIVED" || transfer.status === "RESOLVED"
      ? "positive"
      : "accent";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "Line Items",
      value: formatGroupedNumber(summary.lineCount),
      mono: true,
    },
    {
      label: "Requested Qty",
      value: `${formatGroupedNumber(summary.requestedTotal)} ${summary.uomLabel}`,
      mono: true,
    },
    {
      label: "Dispatched Qty",
      value: `${formatGroupedNumber(summary.dispatchedTotal)} ${summary.uomLabel}`,
      mono: true,
      tone: summary.dispatchedTotal > 0 ? "default" : "muted",
    },
    {
      label: "Received Qty",
      value: `${formatGroupedNumber(summary.receivedTotal)} ${summary.uomLabel}`,
      mono: true,
      tone: summary.receivedTotal > 0 ? "positive" : "muted",
    },
  ];

  const statItems: ErpDetailStatItem[] = [
    { label: "Requested", value: formatGroupedNumber(summary.requestedTotal) },
    { label: "Dispatched", value: formatGroupedNumber(summary.dispatchedTotal) },
    {
      label: "Received",
      value: (
        <span
          className={
            summary.receivedTotal > 0
              ? summary.hasDiscrepancy
                ? "text-danger-ink"
                : "text-[var(--tint-ink-mint)]"
              : "text-muted"
          }
        >
          {formatGroupedNumber(summary.receivedTotal)}
        </span>
      ),
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    { label: "Transfer No.", value: transfer.transfer_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge
          tone={resolveTransferStatusTone(transfer.status)}
          mono={false}
        >
          {formatEnumLabel(transfer.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Scope",
      value: formatEnumLabel(transfer.transfer_scope),
    },
    {
      label: "Origin",
      value: transfer.origin_branch_name ?? "—",
    },
    {
      label: "Destination",
      value: transfer.destination_branch_name ?? "—",
    },
  ];

  if (transfer.bap_attachment_key?.trim()) {
    specRows.push({
      label: "BAP Ref",
      value: transfer.bap_attachment_key.trim(),
      mono: true,
    });
  }

  if (transfer.shortage_resolution) {
    specRows.push({
      label: "Shortage Rule",
      value: formatEnumLabel(transfer.shortage_resolution),
      tone: "warning",
    });
  }

  if (transfer.over_receive_resolution) {
    specRows.push({
      label: "Over-Receive Rule",
      value: formatEnumLabel(transfer.over_receive_resolution),
      tone: "warning",
    });
  }

  const auditEntries = buildTransferAuditEntries(transfer);

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Transfer Valuation"
          total={summary.totalValue}
          summaryText={`${summary.lineCount} ${summary.lineCount === 1 ? "SKU" : "SKUs"} · ${formatGroupedNumber(
            summary.dispatchedTotal > 0
              ? summary.dispatchedTotal
              : summary.requestedTotal,
          )} ${summary.uomLabel}`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Receipt Progress">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
        <div className="mt-4 flex items-center gap-2.5">
          <ErpProgressBar
            value={progressCurrent}
            max={progressMax}
            height="xs"
            trackTone="line"
            tone={progressTone}
            className="flex-1"
          />
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
            {completionPct}% {summary.dispatchedTotal > 0 ? "received" : "sent"}
          </span>
        </div>
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Transfer Details">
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
