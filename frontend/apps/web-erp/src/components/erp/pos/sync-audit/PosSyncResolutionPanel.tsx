"use client";

import type {
  PosSyncBatchSummaryDto,
  PosSyncFailedItemDto,
  PosSyncResolutionAction,
} from "@japra/api-contract";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { PosFailedSyncItemCard } from "./PosFailedSyncItemCard";

interface PosSyncResolutionPanelProps {
  batches: PosSyncBatchSummaryDto[];
  failedItems: PosSyncFailedItemDto[];
  canResolve: boolean;
  submitting: boolean;
  onResolveFailedItem: (
    itemId: string,
    payload: {
      resolution_action: PosSyncResolutionAction;
      line_mappings?: Array<{ sku?: string; uom_name?: string }>;
      notes?: string;
    },
  ) => Promise<boolean>;
}

function PosSyncBatchHistoryTable({ batches }: { batches: PosSyncBatchSummaryDto[] }) {
  return (
    <section aria-labelledby="pos-sync-batch-history-heading" className="space-y-3">
      <ErpSectionHeader
        id="pos-sync-batch-history-heading"
        title="Durable Inbox Batch History"
        meta={`${batches.length} ${batches.length === 1 ? "batch" : "batches"}`}
      />
      <ErpTableShell
        isEmpty={batches.length === 0}
        emptyMessage="No durable sync batches recorded yet."
        head={
          <tr>
            <th className="px-4 py-2.5">Device</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5 text-right">Receipts</th>
            <th className="px-4 py-2.5">Received</th>
            <th className="px-4 py-2.5">Notes</th>
          </tr>
        }
      >
        {batches.map((b) => (
          <tr key={b.id}>
            <td className="px-4 py-2.5 font-medium text-ink">
              {b.device_name ?? b.device_id.slice(0, 8)} ·{" "}
              <span className="font-mono text-[10.5px] text-muted">{b.branch_name ?? ""}</span>
            </td>
            <td className="px-4 py-2.5 text-[11px] font-medium text-ink">
              {formatEnumLabel(b.status)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.receipt_count}</td>
            <td className="px-4 py-2.5 font-mono text-[11px] text-muted">
              {formatDateTimeId(b.received_at)}
            </td>
            <td className="px-4 py-2.5 text-muted">{b.failed_reason ?? "—"}</td>
          </tr>
        ))}
      </ErpTableShell>
    </section>
  );
}

export function PosSyncResolutionPanel({
  batches,
  failedItems,
  canResolve,
  submitting,
  onResolveFailedItem,
}: PosSyncResolutionPanelProps) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="pos-sync-failed-items-heading" className="space-y-3">
        <ErpSectionHeader
          id="pos-sync-failed-items-heading"
          title="Failed Sync Receipt Resolution Queue"
          meta={`${failedItems.length} ${failedItems.length === 1 ? "item" : "items"}`}
        />
        {failedItems.length === 0 ? (
          <ErpStatusBox message="No offline receipts failed master data validation." />
        ) : (
          <div className="space-y-3">
            {failedItems.map((item) => (
              <PosFailedSyncItemCard
                key={item.id}
                item={item}
                canResolve={canResolve}
                submitting={submitting}
                onResolveFailedItem={onResolveFailedItem}
              />
            ))}
          </div>
        )}
      </section>

      <PosSyncBatchHistoryTable batches={batches} />
    </div>
  );
}
