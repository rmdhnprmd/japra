import {
  type CoaWorkspaceSummary,
  pluralize,
} from "@/components/erp/finance/coa/coaUtils";
import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const SYSTEM_COLOR = "var(--text)";
const CUSTOM_COLOR = "var(--muted)";

interface CoaSummaryStripProps {
  summary: CoaWorkspaceSummary;
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Quiet statement-style Chart of Accounts overview: active accounts as the
 * primary figure with a system/custom composition bar, plus supporting figures
 * separated by hairlines.
 */
export function CoaSummaryStrip({ summary }: CoaSummaryStripProps) {
  const canChart =
    summary.totalCount > 0 && summary.systemCount >= 0 && summary.customCount >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "custom",
      label: "Custom accounts",
      value: summary.customCount,
      hint:
        summary.customCount === 0
          ? "Only system defaults active"
          : `${pluralize(summary.inUseCustomCount, "account")} with ledger history`,
    },
    {
      key: "archived",
      label: "Archived",
      value: summary.archivedCount,
      hint:
        summary.archivedCount === 0
          ? "All accounts available"
          : "Hidden from new postings",
    },
    {
      key: "opening-balances",
      label: "Opening balances",
      value:
        summary.pendingSubmissionsCount > 0
          ? summary.pendingSubmissionsCount
          : summary.submissionsCount,
      tone: summary.pendingSubmissionsCount > 0 ? "warning" : "default",
      hint:
        summary.pendingSubmissionsCount > 0
          ? `${formatIdr(summary.pendingSubmissionsAmount)} awaiting approval`
          : summary.submissionsCount === 0
            ? "No recent submissions"
            : "All submissions settled",
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Chart of Accounts summary"
      primary={{
        label: "Active accounts",
        value: summary.activeCount,
        hint: `Out of ${pluralize(summary.totalCount, "account")} in this branch scope`,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.totalCount}
              segments={[
                { value: summary.systemCount, color: SYSTEM_COLOR },
                { value: summary.customCount, color: CUSTOM_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={SYSTEM_COLOR} />
                System{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.systemCount, summary.totalCount)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={CUSTOM_COLOR} />
                Custom{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.customCount, summary.totalCount)}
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
