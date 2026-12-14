"use client";

import type { PurchaseRequisitionPriority } from "@japra/api-contract";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { PR_PRIORITY_OPTIONS } from "./prUtils";

interface RequisitionDetailsSectionProps {
  idPrefix: string;
  showBranchSelector?: boolean;
  isAllBranchesScope?: boolean;
  activeBranches?: ActiveModuleBranch[];
  effectiveBranchId?: string;
  effectiveBranch?: EffectiveBranchInfo | null;
  onBranchChange?: (branchId: string) => void;
  priority: PurchaseRequisitionPriority;
  onPriorityChange: (value: PurchaseRequisitionPriority) => void;
  neededByDate: string;
  onNeededByDateChange: (value: string) => void;
  department: string;
  onDepartmentChange: (value: string) => void;
  justification: string;
  onJustificationChange: (value: string) => void;
  disabled?: boolean;
}

export function RequisitionDetailsSection({
  idPrefix,
  showBranchSelector = true,
  isAllBranchesScope = false,
  activeBranches = [],
  effectiveBranchId = "",
  effectiveBranch = null,
  onBranchChange,
  priority,
  onPriorityChange,
  neededByDate,
  onNeededByDateChange,
  department,
  onDepartmentChange,
  justification,
  onJustificationChange,
  disabled = false,
}: RequisitionDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Requisition Header & Urgency"
      description="Specify target branch, requesting department, priority level, and business justification."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {showBranchSelector && onBranchChange ? (
          <ErpBranchScopeField
            id={`${idPrefix}-branch`}
            variant="sheet"
            isAllBranchesScope={isAllBranchesScope}
            effectiveBranchId={effectiveBranchId}
            effectiveBranch={effectiveBranch}
            activeBranches={activeBranches}
            onChange={onBranchChange}
          />
        ) : null}

        <ErpFormField htmlFor={`${idPrefix}-priority`} label="Priority">
          <ErpSelect
            id={`${idPrefix}-priority`}
            noMargin
            disabled={disabled}
            value={priority}
            onChange={(e) => onPriorityChange(e.target.value as PurchaseRequisitionPriority)}
            className={ERP_SPLIT_INPUT_CLASS}
          >
            {PR_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-needed-by`} label="Needed By Date">
          <ErpInput
            id={`${idPrefix}-needed-by`}
            type="date"
            noMargin
            disabled={disabled}
            value={neededByDate}
            onChange={(e) => onNeededByDateChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-department`} label="Department / Cost Center">
          <ErpInput
            id={`${idPrefix}-department`}
            type="text"
            noMargin
            disabled={disabled}
            maxLength={120}
            placeholder="e.g. Warehouse Operations / Kitchen"
            value={department}
            onChange={(e) => onDepartmentChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>
      </div>

      <div className="mt-4">
        <ErpFormField htmlFor={`${idPrefix}-justification`} label="Business Justification">
          <ErpTextarea
            id={`${idPrefix}-justification`}
            rows={2}
            noMargin
            disabled={disabled}
            maxLength={1000}
            placeholder="Explain why these items are needed for operations or replenishment..."
            value={justification}
            onChange={(e) => onJustificationChange(e.target.value)}
            className={ERP_SPLIT_TEXTAREA_CLASS}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
