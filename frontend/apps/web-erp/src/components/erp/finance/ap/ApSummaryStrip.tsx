import { type ApBillsSummary, pluralizeAp } from "@/components/erp/finance/ap/apBillsUtils";
import {
  ErpSummaryBreakdown,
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
          <ErpSummaryBreakdown
            total={summary.openBalance}
            items={[
              {
                key: "payable",
                label: "Payable",
                value: summary.payableBalance,
                color: PAYABLE_COLOR,
              },
              {
                key: "pending-verification",
                label: "Pending verification",
                value: summary.pendingVerificationBalance,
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
