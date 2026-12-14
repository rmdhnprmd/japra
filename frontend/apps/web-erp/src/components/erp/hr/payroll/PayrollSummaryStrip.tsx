import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { pluralize, type PayrollSummaryMetrics } from "./payrollUtils";

const DISBURSED_COLOR = "var(--text)";
const PENDING_COLOR = "var(--muted)";

interface PayrollSummaryStripProps {
  summary: PayrollSummaryMetrics;
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Quiet statement-style payroll overview: headline net payroll figure with
 * disbursed vs pending split, paired with gross, statutory tax/BPJS, and
 * action-required counts separated by hairlines.
 */
export function PayrollSummaryStrip({ summary }: PayrollSummaryStripProps) {
  const canChart =
    summary.totalNet > 0 && summary.disbursedNet >= 0 && summary.pendingNet >= 0;
  const taxAndBpjsTotal =
    summary.totalPph21 + summary.totalBpjsEmployee + summary.totalBpjsEmployer;
  const bpjsTotal = summary.totalBpjsEmployee + summary.totalBpjsEmployer;

  const primaryHint =
    summary.redactedBatches > 0
      ? `Across ${pluralize(summary.visibleBatches, "visible batch", "visible batches")} (${pluralize(summary.redactedBatches, "redacted")}) · ${pluralize(summary.totalRecipients, "recipient")}`
      : `Across ${pluralize(summary.totalBatches, "sub-batch", "sub-batches")} · ${pluralize(summary.totalRecipients, "recipient")}`;

  const actionHint =
    summary.failedDisbursementCount > 0
      ? `${pluralize(summary.failedDisbursementCount, "batch")} with failed payout items`
      : summary.actionRequiredCount > 0
        ? "Awaiting submit, verification, or disbursement"
        : "All batches up to date";

  const figures: ErpSummaryFigure[] = [
    {
      key: "gross",
      label: "Total Gross",
      value: summary.visibleBatches > 0 ? formatIdr(summary.totalGross) : "Redacted",
      hint:
        summary.totalShortageDeduction > 0
          ? `PP 36/2021 deductions: ${formatCompactIdr(summary.totalShortageDeduction)}`
          : "No PP 36/2021 deductions",
    },
    {
      key: "tax-bpjs",
      label: "Tax & BPJS",
      value: summary.visibleBatches > 0 ? formatIdr(taxAndBpjsTotal) : "Redacted",
      hint:
        summary.visibleBatches > 0
          ? `PPh 21 ${formatCompactIdr(summary.totalPph21)} · BPJS ${formatCompactIdr(bpjsTotal)}`
          : "Protected by privacy scope",
    },
    {
      key: "action-required",
      label: "Action Required",
      value: summary.actionRequiredCount,
      tone:
        summary.failedDisbursementCount > 0
          ? "danger"
          : summary.actionRequiredCount > 0
            ? "warning"
            : "default",
      hint: actionHint,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Payroll cycle summary"
      primary={{
        label: "Total Net Payroll",
        value: summary.visibleBatches > 0 ? formatIdr(summary.totalNet) : "Redacted",
        hint: primaryHint,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.totalNet}
              segments={[
                { value: summary.disbursedNet, color: DISBURSED_COLOR },
                { value: summary.pendingNet, color: PENDING_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={DISBURSED_COLOR} />
                Disbursed{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.disbursedNet, summary.totalNet)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={PENDING_COLOR} />
                In Pipeline{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.pendingNet, summary.totalNet)}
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
