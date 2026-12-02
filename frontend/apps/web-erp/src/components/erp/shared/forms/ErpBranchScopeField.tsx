"use client";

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
  className,
}: ErpBranchScopeFieldProps) {
  const resolvedLabelId = labelId ?? `${id}-label`;

  if (isAllBranchesScope) {
    return (
      <ErpFormField htmlFor={id} label={label} className={className}>
        <ErpSelect
          id={id}
          name={name}
          required={required}
          value={effectiveBranchId}
          onChange={(e) => onChange(e.target.value)}
          noMargin
          className="mt-1.5"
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
        {label}
      </p>
      <div
        id={id}
        aria-labelledby={resolvedLabelId}
        className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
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
