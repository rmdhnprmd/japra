"use client";

import type { DashboardPurchasingTrackerDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import type { ErpStatusBadgeTone } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

function poStatusMeta(status: string): {
  label: string;
  tone: ErpStatusBadgeTone;
  dot: string;
} {
  switch (status) {
    case "PARTIALLY_RECEIVED":
      return { label: "Partial", tone: "sky", dot: "var(--erp-sky)" };
    case "APPROVED":
      return { label: "Approved", tone: "mint", dot: "var(--erp-lime)" };
    case "PENDING_APPROVAL":
      return { label: "Approval", tone: "lavender", dot: "var(--accent)" };
    default:
      return { label: "Draft", tone: "neutral", dot: "var(--erp-tangerine)" };
  }
}

export function PurchasingTrackerCard({
  tracker,
}: {
  tracker: DashboardPurchasingTrackerDto;
}) {
  const totalOpen =
    tracker.draft_count +
    tracker.pending_approval_count +
    tracker.approved_count +
    tracker.partial_count;

  return (
    <ErpBentoCard
      title="Open PO Tracker"
      subtitle={`${formatCompactIdr(tracker.open_total_amount)} open commitment`}
      icon="purchasing"
      iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
      badge={
        tracker.bills_pending_verification_count > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {tracker.bills_pending_verification_count} bills pending
          </ErpTonePill>
        ) : (
          <ErpTonePill className="px-2 tabular-nums">
            {totalOpen} open POs
          </ErpTonePill>
        )
      }
      headerHref="/purchasing/orders"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            {
              id: "draft",
              label: "Draft / Pending",
              value: tracker.draft_count + tracker.pending_approval_count,
            },
            { id: "approved", label: "Awaiting GRN", value: tracker.approved_count },
            { id: "partial", label: "Partial GRN", value: tracker.partial_count },
          ]}
        />

        <div className="space-y-2">
          {tracker.open_pos.length === 0 ? (
            <ErpQueueEmpty message="No open purchase orders in this branch." />
          ) : (
            tracker.open_pos.map((po) => {
              const meta = poStatusMeta(po.status);
              return (
                <ErpQueueRow
                  key={po.id}
                  dotColorVar={meta.dot}
                  primary={po.po_number}
                  secondary={
                    po.expected_delivery_date
                      ? `${po.supplier_name} · ETA ${po.expected_delivery_date}`
                      : po.supplier_name
                  }
                  value={formatCompactIdr(po.total_amount)}
                  statusLabel={meta.label}
                  statusTone={meta.tone}
                  href="/purchasing/orders"
                />
              );
            })
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
