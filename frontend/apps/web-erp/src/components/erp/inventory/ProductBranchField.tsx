"use client";

import type { ActiveInventoryBranch } from "./inventoryBranchScope";

interface ProductBranchFieldProps {
  idPrefix: string;
  selectedScope: string;
  effectiveBranchId: string;
  effectiveBranchName?: string | null;
  activeBranches: ActiveInventoryBranch[];
  onChangeBranch: (branchId: string) => void;
}

export function ProductBranchField({
  idPrefix,
  selectedScope,
  effectiveBranchId,
  effectiveBranchName,
  activeBranches,
  onChangeBranch,
}: ProductBranchFieldProps) {
  const branch = activeBranches.find((b) => b.id === effectiveBranchId);

  if (selectedScope === "ALL") {
    return (
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-branch`} className="block text-xs font-medium text-ink">
          Target Branch *
        </label>
        <select
          id={`${idPrefix}-branch`}
          name="branch_id"
          required
          value={effectiveBranchId}
          onChange={(e) => onChangeBranch(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select target branch...</option>
          {activeBranches.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} — {item.name} ({item.unitName})
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="sm:col-span-2">
      <p className="block text-xs font-medium text-ink">Target Branch *</p>
      <div className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink">
        {branch
          ? `${branch.code} — ${branch.name}`
          : effectiveBranchName || "Active Branch Scope"}
      </div>
    </div>
  );
}
