import {
  type PeriodsClaimsSummary,
  pluralize,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const LOCKED_COLOR = "var(--text)";
const OPEN_COLOR = "var(--muted)";

interface PeriodsClaimsSummaryStripProps {
  summary: PeriodsClaimsSummary;
}

/**
 * Quiet statement-style governance overview: locked vs open accounting periods
 * as the headline figure, paired with active reopen windows, tax amendments,
 * and unsettled employee shortage claim exposure.
 */
export function PeriodsClaimsSummaryStrip({ summary }: PeriodsClaimsSummaryStripProps) {
  const nonLockedPeriods = Math.max(0, summary.totalPeriods - summary.lockedPeriods);

  const windowHint =
    summary.reopenedWindowCount > 0
      ? `${pluralize(summary.reopenedWindowCount, "period")} in 48h window`
      : summary.attentionPeriodsCount > 0
        ? `${pluralize(summary.attentionPeriodsCount, "period")} needs compliance review`
        : "No compliance blockers";

  const taxHint =
    summary.pendingTaxCount > 0
      ? `${summary.pendingTaxCount} awaiting filing · ${formatIdr(summary.totalTaxAmount)}`
      : summary.totalTaxRecords > 0
        ? `All filed · ${formatIdr(summary.totalTaxAmount)}`
        : "No SPT Pembetulan drafts";

  const claimsHint =
    summary.openClaimsCount > 0
      ? `Across ${pluralize(summary.openClaimsCount, "unsettled claim")}`
      : "No unsettled claims";

  const figures: ErpSummaryFigure[] = [
    {
      key: "active-windows",
      label: "Open & reopen windows",
      value: summary.openPeriods,
      tone: summary.attentionPeriodsCount > 0 ? "warning" : "default",
      hint: windowHint,
    },
    {
      key: "tax-amendments",
      label: "Tax amendments",
      value: summary.totalTaxRecords,
      tone: summary.pendingTaxCount > 0 ? "warning" : "default",
      hint: taxHint,
    },
    {
      key: "shortage-exposure",
      label: "Shortage exposure",
      value: formatIdr(summary.openClaimsRemaining),
      tone: summary.openClaimsCount > 0 ? "danger" : "default",
      hint: claimsHint,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Periods and compliance summary"
      primary={{
        label: "Accounting periods",
        value:
          summary.totalPeriods > 0
            ? `${summary.lockedPeriods} / ${summary.totalPeriods}`
            : "0",
        hint:
          summary.totalPeriods > 0
            ? `${pluralize(summary.lockedPeriods, "period")} locked · ${pluralize(summary.openPeriods, "period")} open`
            : "No accounting periods opened in this branch scope",
        children:
          summary.totalPeriods > 0 ? (
            <ErpSummaryBreakdown
              total={summary.totalPeriods}
              items={[
                {
                  key: "locked",
                  label: "Locked",
                  value: summary.lockedPeriods,
                  color: LOCKED_COLOR,
                },
                {
                  key: "open",
                  label: "Open / Active",
                  value: nonLockedPeriods,
                  color: OPEN_COLOR,
                },
              ]}
            />
          ) : null,
      }}
      figures={figures}
    />
  );
}
