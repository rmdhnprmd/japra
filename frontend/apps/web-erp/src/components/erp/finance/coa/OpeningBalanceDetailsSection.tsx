"use client";

import { OPENING_BALANCE_DESCRIPTION_MAX_LENGTH } from "@/components/erp/finance/coa/openingBalanceFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";

type ModuleBranchScope = ReturnType<typeof useModuleBranchScope>;

interface OpeningBalanceDetailsSectionProps {
  branchScope: ModuleBranchScope;
  postingDate: string;
  description: string;
  disabled: boolean;
  onPostingDateChange: (date: string) => void;
  onDescriptionChange: (description: string) => void;
}

/**
 * Architectural header identity, branch scope, and batch description section
 * inside ErpSplitFormCanvas for opening balance submissions.
 */
export function OpeningBalanceDetailsSection({
  branchScope,
  postingDate,
  description,
  disabled,
  onPostingDateChange,
  onDescriptionChange,
}: OpeningBalanceDetailsSectionProps) {
  const showBranchSelector =
    branchScope.isAllBranchesScope && branchScope.activeBranches.length > 0;

  return (
    <ErpSplitFormSection
      title="Opening Balance Header"
      description="Set the target branch, posting date, and batch description for this opening balance submission."
    >
      <div className="space-y-5">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {showBranchSelector ? (
            <ErpFormField htmlFor="ob-branch-id" label="Target Branch" required>
              <ErpSelect
                id="ob-branch-id"
                name="branch_id"
                required
                disabled={disabled}
                noMargin
                value={branchScope.effectiveBranchId}
                onChange={(e) => branchScope.setManualBranchId(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              >
                {branchScope.activeBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.code})
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          ) : null}

          <ErpFormField htmlFor="ob-posting-date" label="Posting Date" required>
            <ErpInput
              id="ob-posting-date"
              name="posting_date"
              type="date"
              required
              disabled={disabled}
              noMargin
              value={postingDate}
              onChange={(e) => onPostingDateChange(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>

        <ErpFormField
          htmlFor="ob-description"
          label="Description"
          labelAction={
            <span
              className="font-mono text-[11px] text-muted tabular-nums"
              aria-live="polite"
            >
              {description.length.toLocaleString("id-ID")} /{" "}
              {OPENING_BALANCE_DESCRIPTION_MAX_LENGTH.toLocaleString("id-ID")}
            </span>
          }
        >
          <ErpInput
            id="ob-description"
            name="description"
            disabled={disabled}
            noMargin
            maxLength={OPENING_BALANCE_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="e.g., Branch Opening Balance — FY 2026"
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
