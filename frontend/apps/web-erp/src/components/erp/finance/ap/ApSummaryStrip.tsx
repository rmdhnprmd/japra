import { type ApBillsSummary, pluralizeAp } from "@/components/erp/finance/ap/apBillsUtils";
import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const PAYABLE_COLOR = "var(--text)";
const PENDING_COLOR = "var(--muted)";

interface ApSummaryStripProps {
  summary: ApBillsSummary;
  className?: string;
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Branch-scoped accounts payable summary: open AP balance split between
 * payable/verified bills and pending verification, plus overdue and 3-way mismatch cues.
 */
export function ApSummaryStrip({ summary, className }: ApSummaryStripProps) {
  const canChart =
    summary.openBalance > 0 &&
    summary.payableBalance >= 0 &&
    summary.pendingVerificationBalance >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "pending-verification",
      label: "Pending verification",
      value: summary.pendingVerificationCount,
      tone: summary.pendingVerificationCount > 0 ? "warning" : "default",
      hint:
        summary.pendingVerificationCount === 0
          ? "All bills verified"
          : formatIdr(summary.pendingVerificationBalance),
    },
    {
      key: "overdue",
      label: "Overdue",
      value: summary.overdueCount,
      tone: summary.overdueCount > 0 ? "danger" : "default",
      hint:
        summary.overdueCount === 0
          ? "No bills past due"
          : `${formatIdr(summary.overdueBalance)} past due`,
    },
    {
      key: "variance",
      label: "3-Way variance",
      value: summary.mismatchCount,
      tone: summary.mismatchCount > 0 ? "danger" : "default",
      hint:
        summary.mismatchCount === 0
          ? "All PO-linked bills matched"
          : `${formatIdr(summary.mismatchBalance)} with mismatch`,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Accounts payable summary"
      className={className}
      primary={{
        label: "Open AP balance",
        value: formatIdr(summary.openBalance),
        hint:
          summary.openCount === 0
            ? "All bills settled in this branch scope"
            : `Across ${pluralizeAp(summary.openCount, "open bill")} in this branch scope`,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.openBalance}
              segments={[
                { value: summary.payableBalance, color: PAYABLE_COLOR },
                { value: summary.pendingVerificationBalance, color: PENDING_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={PAYABLE_COLOR} />
                Payable{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.payableBalance, summary.openBalance)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={PENDING_COLOR} />
                Pending verification{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.pendingVerificationBalance, summary.openBalance)}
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
