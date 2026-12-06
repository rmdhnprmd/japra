"use client";

import type { DashboardStaffSubmissionsDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import type { ErpStatusBadgeTone } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

function submissionStatusMeta(status: string): {
  label: string;
  tone: ErpStatusBadgeTone;
  dot: string;
} {
  switch (status) {
    case "REQUEST_CHANGES":
      return { label: "Revise", tone: "warning", dot: "var(--erp-tangerine)" };
    case "ESCALATED":
      return { label: "Escalated", tone: "lavender", dot: "var(--accent)" };
    case "APPROVED":
      return { label: "Approved", tone: "mint", dot: "var(--erp-lime)" };
    case "REJECTED":
      return { label: "Rejected", tone: "danger", dot: "var(--erp-coral)" };
    default:
      return { label: "Pending", tone: "sky", dot: "var(--erp-sky)" };
  }
}

export function StaffMySubmissionsCard({
  submissions,
}: {
  submissions: DashboardStaffSubmissionsDto;
}) {
  return (
    <ErpBentoCard
      title="My Submissions & Revisions"
      subtitle="Approval requests you submitted"
      icon="approvals"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        submissions.revision_needed_count > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {submissions.revision_needed_count} needs revision
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="mint" className="px-2 tabular-nums">
            {submissions.pending_count} in review
          </ErpTonePill>
        )
      }
      headerHref="/approvals"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            { id: "pending", label: "In Review", value: submissions.pending_count },
            {
              id: "revise",
              label: "Needs Revision",
              value: submissions.revision_needed_count,
              valueClassName:
                submissions.revision_needed_count > 0 ? "text-warning-ink" : undefined,
            },
            { id: "approved", label: "Approved 30d", value: submissions.approved_30d_count },
          ]}
        />

        <div className="space-y-2">
          {submissions.items.length === 0 ? (
            <ErpQueueEmpty message="No recent approval submissions." />
          ) : (
            submissions.items.map((item) => {
              const meta = submissionStatusMeta(item.status);
              const secondary =
                item.status === "REQUEST_CHANGES" && item.decision_notes
                  ? `Note: ${item.decision_notes}`
                  : item.summary;
              return (
                <ErpQueueRow
                  key={item.id}
                  dotColorVar={meta.dot}
                  primary={item.reference}
                  secondary={secondary}
                  value={item.amount > 0 ? formatCompactIdr(item.amount) : null}
                  statusLabel={meta.label}
                  statusTone={meta.tone}
                  href="/approvals"
                />
              );
            })
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
