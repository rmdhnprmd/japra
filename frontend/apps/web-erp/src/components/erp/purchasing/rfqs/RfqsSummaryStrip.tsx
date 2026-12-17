import type { PurchaseRfqIndexSummaryDto } from "@japra/api-contract";
import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";

const AWARDED_COLOR = "var(--text)";
const ACTIVE_COLOR = "var(--muted)";
const DRAFT_COLOR = "var(--line)";

interface RfqsSummaryStripProps {
  summary: PurchaseRfqIndexSummaryDto;
  className?: string;
}

/**
 * Branch-scoped RFQ tendering summary: total RFQs and breakdown across
 * awarded, active tenders, and unsubmitted drafts.
 */
export function RfqsSummaryStrip({ summary, className }: RfqsSummaryStripProps) {
  const figures: ErpSummaryFigure[] = [
    {
      key: "active-tenders",
      label: "Active tenders",
      value: summary.active_count,
      tone: summary.active_count > 0 ? "warning" : "default",
      hint:
        summary.active_count === 0
          ? "No open or evaluating RFQs"
          : "Open & evaluating quotes",
    },
    {
      key: "awarded",
      label: "Awarded",
      value: summary.awarded_count,
      tone: summary.awarded_count > 0 ? "positive" : "default",
      hint:
        summary.awarded_count === 0
          ? "No RFQs awarded yet"
          : "Converted to PO",
    },
    {
      key: "drafts",
      label: "Drafts",
      value: summary.draft_count,
      tone: "default",
      hint:
        summary.draft_count === 0
          ? "No unsubmitted drafts"
          : "Not yet issued to vendors",
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="RFQs summary"
      className={className}
      primary={{
        label: "Total RFQs",
        value: summary.total_count,
        hint:
          summary.active_count === 0
            ? "No active tenders in this branch scope"
            : `${summary.active_count === 1 ? "1 active tender" : `${summary.active_count} active tenders`} awaiting quotes or evaluation`,
        children:
          summary.total_count > 0 ? (
            <ErpSummaryBreakdown
              total={summary.total_count}
              items={[
                {
                  key: "awarded",
                  label: "Awarded",
                  value: summary.awarded_count,
                  color: AWARDED_COLOR,
                },
                {
                  key: "active-tenders",
                  label: "Active tenders",
                  value: summary.active_count,
                  color: ACTIVE_COLOR,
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
