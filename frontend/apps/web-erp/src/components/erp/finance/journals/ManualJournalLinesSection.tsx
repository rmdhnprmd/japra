"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { BookOpen, Plus } from "lucide-react";
import { FinanceLedgerLineEditor } from "@/components/erp/finance/FinanceLedgerLineEditor";
import type {
  FinanceLedgerLineDraft,
  FinanceLedgerTotals,
} from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpButton,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatIdr } from "@/lib/workspace/formatters";

interface ManualJournalLinesSectionProps {
  coas: CoaAccountDto[];
  lines: FinanceLedgerLineDraft[];
  totals: FinanceLedgerTotals;
  hasDuplicateSingleCoa: boolean;
  submitting: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onRemoveLine: (key: string) => void;
}

export function ManualJournalLinesSection({
  coas,
  lines,
  totals,
  hasDuplicateSingleCoa,
  submitting,
  onAddLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: ManualJournalLinesSectionProps) {
  return (
    <ErpFormSectionCard
      icon={BookOpen}
      title="Journal Lines"
      description="Add balanced Debit and Credit lines across at least 2 distinct COA accounts."
      actions={
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAddLine}
          disabled={submitting}
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Line</span>
        </ErpButton>
      }
    >
      <div className="mt-4 space-y-4">
        <FinanceLedgerLineEditor
          lines={lines}
          coas={coas}
          minLines={2}
          idPrefix="mj-line"
          disabled={submitting}
          coaPlaceholder="Select COA Account..."
          memoLabel="Line Memo"
          memoPlaceholder="Optional line-specific memo (defaults to journal description)"
          onUpdateLine={onUpdateLine}
          onDebitChange={onDebitChange}
          onCreditChange={onCreditChange}
          onRemoveLine={onRemoveLine}
        />

        {hasDuplicateSingleCoa ? (
          <ErpCallout tone="danger" size="sm" role="alert">
            Debit and Credit lines must use at least 2 distinct COA accounts.
          </ErpCallout>
        ) : null}

        {(totals.debit > 0 || totals.credit > 0) && !totals.isBalanced ? (
          <ErpCallout tone="warning" size="sm" role="status">
            Entry is out of balance by{" "}
            <span className="font-mono font-semibold">
              {formatIdr(totals.difference)}
            </span>
            . Total Debit must equal Total Credit before submission.
          </ErpCallout>
        ) : null}
      </div>
    </ErpFormSectionCard>
  );
}
