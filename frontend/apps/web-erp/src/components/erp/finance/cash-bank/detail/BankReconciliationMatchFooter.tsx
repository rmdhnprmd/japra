"use client";

import { formatSignedIdr } from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpCheckboxField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface BankReconciliationMatchFooterProps {
  recId: string;
  differenceAmount: number;
  hasVariance: boolean;
  submitting: boolean;
  createAdj: boolean;
  adjNotes: string;
  selectedCount: number;
  unmatchedCount: number;
  canSubmitMatch: boolean;
  onCreateAdjChange: (checked: boolean) => void;
  onAdjNotesChange: (value: string) => void;
  onSubmitMatch: () => Promise<void>;
}

export function BankReconciliationMatchFooter({
  recId,
  differenceAmount,
  hasVariance,
  submitting,
  createAdj,
  adjNotes,
  selectedCount,
  unmatchedCount,
  canSubmitMatch,
  onCreateAdjChange,
  onAdjNotesChange,
  onSubmitMatch,
}: BankReconciliationMatchFooterProps) {
  return (
    <div className="mt-5 space-y-4 border-t border-line/80 pt-5 text-xs">
      {hasVariance ? (
        <div className="space-y-2.5">
          <ErpCheckboxField
            id={`rec-create-adj-${recId}`}
            name="create_adjustment"
            checked={createAdj}
            disabled={submitting}
            onChange={(e) => onCreateAdjChange(e.target.checked)}
            className="size-3.5"
            label={`Create adjustment entry for ${formatSignedIdr(differenceAmount)} variance (routes to Approval Inbox)`}
          />
          {createAdj ? (
            <ErpInput
              id={`rec-adj-notes-${recId}`}
              name="adjustment_notes"
              noMargin
              aria-label="Adjustment notes"
              value={adjNotes}
              disabled={submitting}
              onChange={(e) => onAdjNotesChange(e.target.value)}
              placeholder="Adjustment notes..."
              className={ERP_SPLIT_INPUT_CLASS}
            />
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11.5px] tabular-nums text-muted">
          {unmatchedCount > 0
            ? `${selectedCount} of ${unmatchedCount} unmatched selected`
            : "All lines matched"}
        </span>
        <ErpButton
          type="button"
          size="md"
          rounded="xl"
          variant="cta"
          disabled={!canSubmitMatch}
          onClick={() => void onSubmitMatch()}
        >
          {submitting
            ? "Submitting..."
            : hasVariance
              ? "Match & Escalate Adjustment"
              : "Match & Reconcile"}
        </ErpButton>
      </div>
    </div>
  );
}
