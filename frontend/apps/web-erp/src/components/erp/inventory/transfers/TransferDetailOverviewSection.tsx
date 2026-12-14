"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  FileCheck2,
  GitCompareArrows,
  Paperclip,
} from "lucide-react";
import { InventoryDetailBranchIdentity } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailDocumentNumberPill,
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import type { TransferSummary } from "./transferUtils";

/**
 * Quiet Luxury overview section for a Branch Transfer detail sheet:
 * displays the origin -> destination route, scope/BAP metadata, and discrepancy resolution callouts.
 */
export function TransferDetailOverviewSection({
  transfer,
  summary,
  tenantTimezone,
}: {
  transfer: BranchTransferDto;
  summary: TransferSummary;
  tenantTimezone?: string | null;
}) {
  const hasResolutionInfo = Boolean(
    transfer.shortage_resolution ||
      transfer.over_receive_resolution ||
      transfer.resolution_notes?.trim() ||
      summary.hasDiscrepancy,
  );
  const isEscalated =
    transfer.status === "SHORTAGE_ESCALATED" ||
    transfer.status === "OVER_RECEIVED";

  return (
    <ErpSplitFormSection
      title="Transfer Route & Scope"
      description="Inter-branch stock movement path, governance scope, and dispatch timestamps."
      actions={
        <ErpDetailDocumentNumberPill
          value={transfer.transfer_number}
          label="transfer number"
        />
      }
    >
      <div className="grid gap-4 rounded-xl border border-line/80 bg-bg/45 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
        <InventoryDetailBranchIdentity
          label="Origin Branch"
          name={transfer.origin_branch_name}
          code={transfer.origin_branch_code}
          unitName={transfer.origin_unit_name}
        />

        <div className="hidden items-center justify-center sm:flex">
          <span className="inline-flex size-8 items-center justify-center rounded-full border border-line bg-surface text-muted">
            <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </div>

        <InventoryDetailBranchIdentity
          label="Destination Branch"
          name={transfer.destination_branch_name}
          code={transfer.destination_branch_code}
          unitName={transfer.destination_unit_name}
        />
      </div>

      {hasResolutionInfo ? (
        <ErpCallout
          tone={isEscalated ? "danger" : "warning"}
          size="sm"
          icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}
          className="mt-5"
        >
          <div className="space-y-1">
            <p className="font-semibold">
              {isEscalated
                ? `Quantity discrepancy escalated (${formatEnumLabel(transfer.status)})`
                : "Discrepancy resolution recorded"}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {transfer.shortage_resolution ? (
                <span>
                  Shortage:{" "}
                  <strong className="font-medium text-ink">
                    {formatEnumLabel(transfer.shortage_resolution)}
                  </strong>
                </span>
              ) : null}
              {transfer.over_receive_resolution ? (
                <span>
                  Over-Receive:{" "}
                  <strong className="font-medium text-ink">
                    {formatEnumLabel(transfer.over_receive_resolution)}
                  </strong>
                </span>
              ) : null}
            </div>
            {transfer.resolution_notes?.trim() ? (
              <p className="text-xs leading-relaxed">
                {transfer.resolution_notes.trim()}
              </p>
            ) : null}
          </div>
        </ErpCallout>
      ) : null}

      <ErpDetailFieldGrid className="mt-6">
        <ErpDetailField icon={GitCompareArrows} label="Transfer Scope">
          <ErpStatusBadge tone="sky" mono={false} shape="pill">
            {formatEnumLabel(transfer.transfer_scope)}
          </ErpStatusBadge>
        </ErpDetailField>

        <ErpDetailField icon={CalendarClock} label="Created" mono>
          {formatDateTimeId(transfer.created_at, "—", tenantTimezone)}
        </ErpDetailField>

        <ErpDetailField
          icon={CalendarClock}
          label="Dispatched At"
          mono={Boolean(transfer.dispatched_at)}
          muted={!transfer.dispatched_at}
        >
          {transfer.dispatched_at
            ? formatDateTimeId(transfer.dispatched_at, "—", tenantTimezone)
            : "Pending dispatch"}
        </ErpDetailField>

        <ErpDetailField
          icon={FileCheck2}
          label="Received At"
          mono={Boolean(transfer.received_at)}
          muted={!transfer.received_at}
        >
          {transfer.received_at
            ? formatDateTimeId(transfer.received_at, "—", tenantTimezone)
            : "Pending destination receipt"}
        </ErpDetailField>

        {transfer.bap_attachment_key?.trim() ? (
          <ErpDetailField
            icon={Paperclip}
            label="Emergency BAP Reference"
            mono
            fullWidth
          >
            <span className="inline-flex items-center gap-1.5 break-all">
              <span>{transfer.bap_attachment_key.trim()}</span>
              <ErpCopyButton
                value={transfer.bap_attachment_key.trim()}
                ariaLabel="Copy BAP attachment reference"
                title="Copy BAP reference"
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          </ErpDetailField>
        ) : null}
      </ErpDetailFieldGrid>
    </ErpSplitFormSection>
  );
}
