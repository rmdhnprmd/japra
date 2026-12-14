"use client";

import type { PurchaseRequisitionDetailDto } from "@japra/api-contract";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface RfqDetailsSectionProps {
  idPrefix: string;
  sourcePr: PurchaseRequisitionDetailDto | null;
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  title: string;
  onTitleChange: (value: string) => void;
  deadline: string;
  onDeadlineChange: (value: string) => void;
  disabled?: boolean;
}

export function RfqDetailsSection({
  idPrefix,
  sourcePr,
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  title,
  onTitleChange,
  deadline,
  onDeadlineChange,
  disabled = false,
}: RfqDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="RFQ Details & Deadline"
      description="Set tender title, receiving branch, and quote submission deadline."
    >
      {sourcePr ? (
        <ErpCallout tone="accent" size="sm" className="mb-4 px-3 py-2">
          Linked to approved requisition{" "}
          <span className="font-mono font-semibold">{sourcePr.pr_number}</span>. Requested items
          and preferred suppliers have been pre-loaded.
        </ErpCallout>
      ) : null}

      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ErpFormField htmlFor={`${idPrefix}-title`} label="RFQ Title *">
            <ErpInput
              id={`${idPrefix}-title`}
              type="text"
              noMargin
              required
              disabled={disabled}
              maxLength={160}
              placeholder="e.g., Q4 Raw Material Tender — Flour & Packaging"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>

        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={activeBranches}
          onChange={onBranchChange}
        />

        <ErpFormField htmlFor={`${idPrefix}-deadline`} label="Submission Deadline">
          <ErpInput
            id={`${idPrefix}-deadline`}
            type="date"
            noMargin
            disabled={disabled}
            value={deadline}
            onChange={(e) => onDeadlineChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
