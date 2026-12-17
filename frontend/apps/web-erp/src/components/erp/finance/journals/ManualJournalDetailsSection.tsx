"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import {
  AnalyticDimensionSelectors,
  type AnalyticDimensionSelection,
} from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { MANUAL_JOURNAL_DESCRIPTION_MAX_LENGTH } from "@/components/erp/finance/journals/manualJournalFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpLinkButton,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import type { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";

type ModuleBranchScope = ReturnType<typeof useModuleBranchScope>;

interface ManualJournalDetailsSectionProps {
  branchScope: ModuleBranchScope;
  coas: CoaAccountDto[];
  postingDate: string;
  description: string;
  dimensions: AnalyticDimensionSelection;
  disabled: boolean;
  onPostingDateChange: (date: string) => void;
  onDescriptionChange: (description: string) => void;
  onDimensionsChange: (dimensions: AnalyticDimensionSelection) => void;
}

/**
 * Architectural journal identity, branch scope, and memo section inside ErpSplitFormCanvas.
 */
export function ManualJournalDetailsSection({
  branchScope,
  coas,
  postingDate,
  description,
  dimensions,
  disabled,
  onPostingDateChange,
  onDescriptionChange,
  onDimensionsChange,
}: ManualJournalDetailsSectionProps) {
  const showBranchSelector =
    branchScope.isAllBranchesScope && branchScope.activeBranches.length > 0;

  return (
    <ErpSplitFormSection
      title="Journal Details"
      description="Set the posting date and memo describing the purpose of this manual adjustment."
    >
      {coas.length === 0 ? (
        <ErpCallout tone="warning" size="md" className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              No Chart of Accounts entries are available for the active branch
              scope. Create COA accounts before submitting a manual journal.
            </span>
            <ErpLinkButton href="/finance/coa" size="sm">
              <span>Open Chart of Accounts</span>
            </ErpLinkButton>
          </div>
        </ErpCallout>
      ) : null}

      <div className="space-y-5">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {showBranchSelector ? (
            <ErpFormField
              htmlFor="mj-branch-id"
              label="Target Branch"
              required
            >
              <ErpSelect
                id="mj-branch-id"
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

          <ErpFormField htmlFor="mj-posting-date" label="Posting Date" required>
            <ErpInput
              id="mj-posting-date"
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
          htmlFor="mj-description"
          label="Journal Memo / Description"
          required
          labelAction={
            <span
              className="font-mono text-[11px] text-muted tabular-nums"
              aria-live="polite"
            >
              {description.length.toLocaleString("id-ID")} /{" "}
              {MANUAL_JOURNAL_DESCRIPTION_MAX_LENGTH.toLocaleString("id-ID")}
            </span>
          }
        >
          <ErpTextarea
            id="mj-description"
            name="description"
            rows={3}
            required
            disabled={disabled}
            noMargin
            maxLength={MANUAL_JOURNAL_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="e.g., Monthly accrued utility expense or petty cash adjustment"
            className={ERP_SPLIT_TEXTAREA_CLASS}
          />
        </ErpFormField>

        <AnalyticDimensionSelectors
          branchId={branchScope.effectiveBranchId || undefined}
          value={dimensions}
          onChange={onDimensionsChange}
          idPrefix="mj-dim"
        />
      </div>
    </ErpSplitFormSection>
  );
}
