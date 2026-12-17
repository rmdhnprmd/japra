"use client";

import type { CoaAccountDto, ProjectSummaryDto } from "@japra/api-contract";
import { FinanceLedgerLineEditor } from "@/components/erp/finance/FinanceLedgerLineEditor";
import {
  MANUAL_JOURNAL_MIN_DISTINCT_COAS,
  MANUAL_JOURNAL_MIN_LINES,
} from "@/components/erp/finance/journals/manualJournalFormUtils";
import type {
  FinanceLedgerLineDraft,
  FinanceLedgerTotals,
} from "@/components/erp/finance/useFinanceLedgerLines";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatIdr } from "@/lib/workspace/formatters";

interface ManualJournalLinesSectionProps {
  coas: CoaAccountDto[];
  projects?: ProjectSummaryDto[];
  lines: FinanceLedgerLineDraft[];
  totals: FinanceLedgerTotals;
  hasDuplicateSingleCoa: boolean;
  submitting: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onAutoBalanceLine: (key: string) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Architectural multi-line debit/credit journal editor inside ErpSplitFormCanvas.
 */
export function ManualJournalLinesSection({
  coas,
  projects = [],
  lines,
  totals,
  hasDuplicateSingleCoa,
  submitting,
  onAddLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onAutoBalanceLine,
  onRemoveLine,
}: ManualJournalLinesSectionProps) {
  const showOutOfBalance =
    (totals.debit > 0 || totals.credit > 0) && !totals.isBalanced;
  const neededSideLabel = totals.offsetSide === "CREDIT" ? "Credit" : "Debit";

  const alerts =
    hasDuplicateSingleCoa || showOutOfBalance ? (
      <div className="mt-4 space-y-2.5">
        {hasDuplicateSingleCoa ? (
          <ErpCallout tone="danger" size="sm" role="alert">
            Debit and Credit lines must use at least{" "}
            {MANUAL_JOURNAL_MIN_DISTINCT_COAS} distinct COA accounts.
          </ErpCallout>
        ) : null}

        {showOutOfBalance ? (
          <ErpCallout tone="warning" size="sm" role="status">
            Entry is out of balance by{" "}
            <span className="font-mono font-semibold tabular-nums">
              {formatIdr(totals.difference)}
            </span>{" "}
            (needs {neededSideLabel}). Total Debit must equal Total Credit before
            submission.
          </ErpCallout>
        ) : null}
      </div>
    ) : null;

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title="Journal Lines"
      description={`Add balanced Debit and Credit lines across at least ${MANUAL_JOURNAL_MIN_DISTINCT_COAS} distinct COA accounts.`}
      addLabel="Add Journal Line"
      addDisabled={submitting}
      onAdd={onAddLine}
      footer={alerts}
    >
      <FinanceLedgerLineEditor
        variant="sheet"
        lines={lines}
        coas={coas}
        projects={projects}
        minLines={MANUAL_JOURNAL_MIN_LINES}
        idPrefix="mj-line"
        disabled={submitting}
        coaPlaceholder="Select COA Account..."
        memoLabel="Line Memo"
        memoPlaceholder="Optional line-specific memo (defaults to journal description)"
        autoBalanceSide={totals.offsetSide}
        autoBalanceAmount={totals.difference}
        onAutoBalanceLine={onAutoBalanceLine}
        onUpdateLine={onUpdateLine}
        onDebitChange={onDebitChange}
        onCreditChange={onCreditChange}
        onRemoveLine={onRemoveLine}
      />
    </ErpLineItemsEditorShell>
  );
}
