"use client";

import type { PosSyncFailedItemDto, PosSyncResolutionAction } from "@japra/api-contract";
import { useState } from "react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface PosFailedSyncItemCardProps {
  item: PosSyncFailedItemDto;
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

/**
 * Renders a failed POS sync receipt card with isolated inline SKU/UoM override state.
 */
export function PosFailedSyncItemCard({
  item,
  canResolve,
  submitting,
  onResolveFailedItem,
}: PosFailedSyncItemCardProps) {
  const [editing, setEditing] = useState(false);
  const [skuOverride, setSkuOverride] = useState("");
  const [uomOverride, setUomOverride] = useState("");
  const [notes, setNotes] = useState("");

  const isOpen = item.item_status === "FAILED_PENDING" || item.item_status === "RESUBMITTED";

  return (
    <ErpDocumentCard
      documentNumber={<span className="text-ink">{item.receipt_number}</span>}
      badges={
        <>
          <ErpStatusBadge tone="danger" className="px-2 font-normal">
            {item.error_code}
          </ErpStatusBadge>
          <ErpStatusBadge tone="neutral" className="px-2 font-normal text-muted">
            {item.item_status}
          </ErpStatusBadge>
        </>
      }
      meta={
        <>
          <span className="block text-xs text-muted">{item.failure_reason}</span>
          <span className="mt-1.5 block font-mono text-[10.5px]">
            {item.branch_name ?? item.branch_id} · {item.device_name ?? item.device_id} ·{" "}
            {formatDateTimeId(item.created_at)}
            {item.approval_item_id
              ? ` · Escalated to Tenant Admin Approval: ${item.approval_item_id.slice(0, 8)}`
              : ""}
          </span>
        </>
      }
      headerRight={
        canResolve && isOpen ? (
          <div className="flex flex-wrap gap-2">
            <ErpButton
              size="sm"
              disabled={submitting}
              onClick={() =>
                void onResolveFailedItem(item.id, {
                  resolution_action: "RETRY_MASTER_SYNC",
                })
              }
              className="text-[11px]"
            >
              Retry Master Data Sync
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => setEditing((prev) => !prev)}
              className="text-[11px]"
            >
              Edit SKU/UoM &amp; Resubmit
            </ErpButton>
            <ErpButton
              variant="danger"
              size="sm"
              disabled={submitting}
              onClick={() =>
                void onResolveFailedItem(item.id, {
                  resolution_action: "DISCARD_SUSPENSE",
                  notes: "Discard item and open ad-hoc stock opname",
                })
              }
              className="text-[11px] font-medium"
            >
              Discard to Suspense + Opname
            </ErpButton>
          </div>
        ) : null
      }
      afterFooter={
        editing ? (
          <div className="mt-4 grid gap-2.5 rounded-xl border border-line bg-bg p-4 md:grid-cols-4">
            <ErpInput
              noMargin
              mono
              sizeVariant="compact"
              aria-label="Replacement SKU"
              placeholder="Replacement SKU (optional)"
              value={skuOverride}
              onChange={(e) => setSkuOverride(e.target.value)}
              className="bg-surface text-xs"
            />
            <ErpInput
              noMargin
              mono
              sizeVariant="compact"
              aria-label="Replacement UoM"
              placeholder="Replacement UoM (e.g., PCS/BOX)"
              value={uomOverride}
              onChange={(e) => setUomOverride(e.target.value)}
              className="bg-surface text-xs"
            />
            <ErpInput
              noMargin
              sizeVariant="compact"
              aria-label="Resolution notes"
              placeholder="Resolution notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="bg-surface text-xs"
            />
            <ErpButton
              variant="cta"
              size="sm"
              disabled={submitting}
              onClick={async () => {
                const ok = await onResolveFailedItem(item.id, {
                  resolution_action: "EDIT_RESUBMIT",
                  line_mappings: [
                    {
                      ...(skuOverride.trim() ? { sku: skuOverride.trim() } : {}),
                      ...(uomOverride.trim() ? { uom_name: uomOverride.trim() } : {}),
                    },
                  ],
                  notes: notes.trim() || undefined,
                });
                if (ok) {
                  setEditing(false);
                }
              }}
            >
              Save &amp; Reprocess
            </ErpButton>
          </div>
        ) : null
      }
    />
  );
}
