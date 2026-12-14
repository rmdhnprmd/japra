"use client";

import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { cn } from "@/lib/utils";
import { ErpFormField, ErpSelect } from "./ErpFormPrimitives";
import type { ActiveModuleBranch, EffectiveBranchInfo } from "../utils/moduleBranchScope";

interface ErpBranchScopeFieldProps {
  id: string;
  labelId?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  effectiveBranch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  activeBranches: ActiveModuleBranch[];
  onChange: (branchId: string) => void;
  showUnitName?: boolean;
  required?: boolean;
  disabled?: boolean;
  variant?: "default" | "sheet";
  className?: string;
}

/**
 * Renders an editable branch selector when the sidebar scope is "ALL",
 * or a locked scope indicator when a specific branch is active.
 */
export function ErpBranchScopeField({
  id,
  labelId,
  name = "branch_id",
  label = "Target Branch *",
  placeholder = "Select target branch...",
  isAllBranchesScope,
  effectiveBranchId,
  effectiveBranch,
  activeBranches,
  onChange,
  showUnitName = false,
  required = true,
  disabled = false,
  variant = "default",
  className,
}: ErpBranchScopeFieldProps) {
  const resolvedLabelId = labelId ?? `${id}-label`;
  const isSheet = variant === "sheet";
  const resolvedLabel =
    isSheet && label === "Target Branch *" ? "Target Branch" : label;

  if (isAllBranchesScope) {
    return (
      <ErpFormField
        htmlFor={id}
        label={resolvedLabel}
        required={isSheet ? required : undefined}
        className={className}
      >
        <ErpSelect
          id={id}
          name={name}
          required={required}
          disabled={disabled}
          value={effectiveBranchId}
          onChange={(e) => onChange(e.target.value)}
          noMargin
          className={isSheet ? ERP_SPLIT_INPUT_CLASS : "mt-1.5"}
        >
          <option value="">{placeholder}</option>
          {activeBranches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.code} — {branch.name}
              {showUnitName && branch.unitName ? ` (${branch.unitName})` : ""}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
    );
  }

  return (
    <div className={className}>
      <p id={resolvedLabelId} className="block text-xs font-medium text-ink">
        {resolvedLabel}
        {isSheet && required ? (
          <span className="ml-0.5 text-danger-ink" aria-hidden>
            *
          </span>
        ) : null}
      </p>
      <div
        id={id}
        aria-labelledby={resolvedLabelId}
        className={cn(
          "mt-1.5 flex items-center rounded-lg border border-line bg-bg/70 px-3 text-xs font-medium text-ink",
          isSheet ? "h-10 text-[13px]" : "min-h-9 py-2",
        )}
      >
        {effectiveBranch
          ? effectiveBranch.code
            ? `${effectiveBranch.code} — ${effectiveBranch.name}`
            : effectiveBranch.name
          : "Active Branch Scope"}
      </div>
    </div>
  );
}
