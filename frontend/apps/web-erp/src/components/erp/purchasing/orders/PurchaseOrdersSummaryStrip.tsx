import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";
import type { PurchaseOrdersSummaryDto } from "@/lib/workspace/client/purchasing/orders";

const APPROVED_COLOR = "var(--text)";
const PENDING_COLOR = "var(--muted)";

interface PurchaseOrdersSummaryStripProps {
  summary: PurchaseOrdersSummaryDto;
  className?: string;
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

function pluralizePo(count: number, singular: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${singular}s`;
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
            : `Across ${pluralizePo(summary.open_count, "active PO")} in this branch scope`,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.open_commitment}
              segments={[
                { value: summary.awaiting_receipt_amount, color: APPROVED_COLOR },
                { value: summary.pending_approval_amount, color: PENDING_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={APPROVED_COLOR} />
                Approved{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.awaiting_receipt_amount, summary.open_commitment)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={PENDING_COLOR} />
                Pending approval{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.pending_approval_amount, summary.open_commitment)}
                </span>
              </span>
            </div>
          </div>
        ) : null,
      }}
      figures={figures}
    />
  );
}
