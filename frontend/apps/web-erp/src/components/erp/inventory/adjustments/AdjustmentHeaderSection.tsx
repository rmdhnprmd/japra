"use client";

import type { StockAdjustmentReasonCode } from "@japra/api-contract";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { ADJUSTMENT_REASON_OPTIONS, resolveReasonMeta } from "./adjustmentUtils";

interface AdjustmentHeaderSectionProps {
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  adjustmentDate: string;
  onAdjustmentDateChange: (value: string) => void;
  reasonCode: StockAdjustmentReasonCode;
  onReasonCodeChange: (value: StockAdjustmentReasonCode) => void;
  disabled?: boolean;
}

export function AdjustmentHeaderSection({
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  adjustmentDate,
  onAdjustmentDateChange,
  reasonCode,
  onReasonCodeChange,
  disabled = false,
}: AdjustmentHeaderSectionProps) {
  const reasonMeta = resolveReasonMeta(reasonCode);
  const isPositive = reasonMeta.direction === "positive";

  return (
    <ErpSplitFormSection
      title="Adjustment Header"
      description="Select the target branch, effective posting date, and accounting reason code."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          variant="sheet"
          id="adj-branch"
          name="branch_id"
          label="Branch"
          placeholder="Select branch..."
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={activeBranches}
          onChange={onBranchChange}
          showUnitName
          disabled={disabled}
        />

        <ErpFormField htmlFor="adj-date" label="Adjustment Date" required>
          <ErpInput
            id="adj-date"
            name="adjustment_date"
            type="date"
            required
            noMargin
            disabled={disabled}
            value={adjustmentDate}
            onChange={(e) => onAdjustmentDateChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="adj-reason"
          label="Reason Code"
          required
          className="sm:col-span-2"
        >
          <ErpSelect
            id="adj-reason"
            name="reason_code"
            required
            noMargin
            disabled={disabled}
            value={reasonCode}
            onChange={(e) =>
              onReasonCodeChange(e.target.value as StockAdjustmentReasonCode)
            }
            className={ERP_SPLIT_INPUT_CLASS}
          >
            {ADJUSTMENT_REASON_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-y border-line/70 bg-bg/35 px-4 py-2.5 text-xs">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-[11px] font-medium text-muted">GL Mapping</span>
            <span className="font-mono text-[11.5px] text-ink">
              {reasonMeta.glHint}
            </span>
          </div>

          <ErpStatusBadge
            tone={isPositive ? "mint" : "warning"}
            mono={false}
            className="px-2.5 py-0.5 text-[11px] font-medium"
          >
            {isPositive ? "Inbound (+)" : "Write-Off (−)"}
          </ErpStatusBadge>
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
