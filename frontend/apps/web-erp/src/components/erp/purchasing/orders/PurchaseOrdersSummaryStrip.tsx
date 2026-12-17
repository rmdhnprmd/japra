import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr, pluralize } from "@/lib/workspace/formatters";
import type { PurchaseOrdersSummaryDto } from "@/lib/workspace/client/purchasing/orders";

const APPROVED_COLOR = "var(--text)";
const PENDING_COLOR = "var(--muted)";

interface PurchaseOrdersSummaryStripProps {
  summary: PurchaseOrdersSummaryDto;
  className?: string;
}

/**
 * Branch-scoped purchase order commitment summary: open PO commitment split between
 * approved/receiving POs and pending approval, plus awaiting receipt and draft cues.
 */
export function PurchaseOrdersSummaryStrip({
  summary,
  className,
}: PurchaseOrdersSummaryStripProps) {
  const canChart =
    summary.open_commitment > 0 &&
    summary.awaiting_receipt_amount >= 0 &&
    summary.pending_approval_amount >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "pending-approval",
      label: "Pending approval",
      value: summary.pending_approval_count,
      tone: summary.pending_approval_count > 0 ? "warning" : "default",
      hint:
        summary.pending_approval_count === 0
          ? "No POs waiting review"
          : formatIdr(summary.pending_approval_amount),
    },
    {
      key: "awaiting-receipt",
      label: "Awaiting receipt",
      value: summary.awaiting_receipt_count,
      tone: "default",
      hint:
        summary.awaiting_receipt_count === 0
          ? "All approved POs received"
          : `${summary.partially_received_count} partial · ${formatIdr(summary.awaiting_receipt_amount)}`,
    },
    {
      key: "drafts",
      label: "Drafts",
      value: summary.draft_count,
      tone: "default",
      hint:
        summary.draft_count === 0
          ? "No unsubmitted drafts"
          : `${formatIdr(summary.draft_amount)} not submitted`,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Purchase orders summary"
      className={className}
      primary={{
        label: "Open PO commitment",
        value: formatIdr(summary.open_commitment),
        hint:
          summary.open_count === 0
            ? "No open purchase orders in this branch scope"
            : `Across ${pluralize(summary.open_count, "active PO")} in this branch scope`,
        children: canChart ? (
          <ErpSummaryBreakdown
            total={summary.open_commitment}
            items={[
              {
                key: "approved",
                label: "Approved",
                value: summary.awaiting_receipt_amount,
                color: APPROVED_COLOR,
              },
              {
                key: "pending-approval",
                label: "Pending approval",
                value: summary.pending_approval_amount,
                color: PENDING_COLOR,
              },
            ]}
          />
        ) : null,
      }}
      figures={figures}
    />
  );
}
