import { formatScopeTitle } from "@/components/erp/finance/reports/reportUtils";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

interface FinancialReportMetadataBarProps {
  branchName: string;
  viewScope: "CONSOLIDATED" | "BRANCH";
  periodLabel: string;
  eliminationApplied: boolean;
  eliminatedAccountCount?: number;
  isBalanced?: boolean;
}

/**
 * Quiet statement header strip displaying the reporting entity, active period,
 * inter-branch elimination status, and optional balance verification badge.
 */
export function FinancialReportMetadataBar({
  branchName,
  viewScope,
  periodLabel,
  eliminationApplied,
  eliminatedAccountCount,
  isBalanced,
}: FinancialReportMetadataBarProps) {
  const scopeTitle = formatScopeTitle(branchName, viewScope);
  const eliminationNote = eliminationApplied
    ? typeof eliminatedAccountCount === "number" && eliminatedAccountCount > 0
      ? `Inter-branch eliminated · ${eliminatedAccountCount} clearing ${
          eliminatedAccountCount === 1 ? "account" : "accounts"
        }`
      : "Inter-branch elimination active"
    : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line/70 pb-4">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-semibold tracking-[-0.01em] text-ink">{scopeTitle}</p>
        <p className="text-xs text-muted">
          <span>{periodLabel}</span>
          {eliminationNote ? (
            <>
              <span aria-hidden className="mx-2 text-line-strong">
                ·
              </span>
              <span>{eliminationNote}</span>
            </>
          ) : null}
        </p>
      </div>

      {typeof isBalanced === "boolean" ? (
        <ErpStatusBadge tone={isBalanced ? "mint" : "danger"} mono={false}>
          {isBalanced ? "Balanced" : "Unbalanced"}
        </ErpStatusBadge>
      ) : null}
    </div>
  );
}
