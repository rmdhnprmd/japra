import type { PurchaseRequisitionIndexSummaryDto } from "@japra/api-contract";
import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const READY_COLOR = "var(--text)";
const PENDING_COLOR = "var(--muted)";
const DRAFT_COLOR = "var(--line)";

interface RequisitionsSummaryStripProps {
  summary: PurchaseRequisitionIndexSummaryDto;
  className?: string;
}

/**
 * Branch-scoped purchase requisition pipeline summary: open estimated value and
 * sourcing readiness breakdown across draft, pending approval, and approved PRs.
 */
export function RequisitionsSummaryStrip({
  summary,
  className,
}: RequisitionsSummaryStripProps) {
  const openCount =
    summary.draft_count + summary.pending_approval_count + summary.approved_count;

  const figures: ErpSummaryFigure[] = [
    {
      key: "pending-approval",
      label: "Pending approval",
      value: summary.pending_approval_count,
      tone: summary.pending_approval_count > 0 ? "warning" : "default",
      hint:
        summary.pending_approval_count === 0
          ? "No PRs waiting review"
          : "In Approval Inbox",
    },
    {
      key: "ready-to-source",
      label: "Ready to source",
      value: summary.approved_count,
      tone: summary.approved_count > 0 ? "positive" : "default",
      hint:
        summary.approved_count === 0
          ? "No approved PRs pending sourcing"
          : "Ready for RFQ or PO",
    },
    {
      key: "drafts",
      label: "Drafts",
      value: summary.draft_count,
      tone: "default",
      hint:
        summary.draft_count === 0 ? "No unsubmitted drafts" : "Not yet submitted",
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Purchase requisitions summary"
      className={className}
      primary={{
        label: "Open estimated value",
        value: formatIdr(summary.open_estimated_total),
        hint:
          openCount === 0
            ? "No open requisitions in this branch scope"
            : `Across ${openCount === 1 ? "1 open requisition" : `${openCount} open requisitions`} · ${summary.total_count} total`,
        children:
          openCount > 0 ? (
            <ErpSummaryBreakdown
              total={openCount}
              items={[
                {
                  key: "ready",
                  label: "Ready to source",
                  value: summary.approved_count,
                  color: READY_COLOR,
                },
                {
                  key: "pending",
                  label: "Pending approval",
                  value: summary.pending_approval_count,
                  color: PENDING_COLOR,
                },
                {
                  key: "draft",
                  label: "Draft",
                  value: summary.draft_count,
                  color: DRAFT_COLOR,
                  inBar: false,
                  visible: summary.draft_count > 0,
                },
              ]}
            />
          ) : null,
      }}
      figures={figures}
    />
  );
}
