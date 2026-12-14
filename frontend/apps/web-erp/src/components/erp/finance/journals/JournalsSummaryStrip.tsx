import {
  type JournalsSummary,
  pluralize,
} from "@/components/erp/finance/journals/journalUtils";
import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const AUTOMATED_COLOR = "var(--text)";
const MANUAL_COLOR = "var(--muted)";

interface JournalsSummaryStripProps {
  summary: JournalsSummary;
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Quiet statement-style ledger overview: active posted volume as the primary
 * figure, paired with automated vs manual split and pending approvals.
 */
export function JournalsSummaryStrip({ summary }: JournalsSummaryStripProps) {
  const canChart =
    summary.activeVolume > 0 &&
    summary.automatedVolume >= 0 &&
    summary.manualVolume >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "automated",
      label: "Automated postings",
      value: summary.automatedCount,
      hint: formatIdr(summary.automatedVolume),
    },
    {
      key: "manual",
      label: "Manual & reversals",
      value: summary.manualCount + summary.reversalCount,
      hint: `${pluralize(summary.manualCount, "manual")} · ${pluralize(summary.reversalCount, "reversal")}`,
    },
    {
      key: "pending",
      label: "Awaiting approval",
      value: summary.pendingCount,
      tone: summary.pendingCount > 0 ? "warning" : "default",
      hint:
        summary.pendingCount === 0
          ? "Nothing waiting for review"
          : `${formatIdr(summary.pendingVolume)} in Approval Inbox`,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="General ledger summary"
      primary={{
        label: "Posted ledger volume",
        value: formatIdr(summary.activeVolume),
        hint: `Across ${pluralize(summary.activeCount, "active posting")} in this branch scope`,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.activeVolume}
              segments={[
                { value: summary.automatedVolume, color: AUTOMATED_COLOR },
                { value: summary.manualVolume, color: MANUAL_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={AUTOMATED_COLOR} />
                Automated{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.automatedVolume, summary.activeVolume)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={MANUAL_COLOR} />
                Manual{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.manualVolume, summary.activeVolume)}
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
