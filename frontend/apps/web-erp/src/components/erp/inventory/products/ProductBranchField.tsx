"use client";

import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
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
  const matched = activeBranches.find((b) => b.id === effectiveBranchId);

  return (
    <ErpBranchScopeField
      id={`${idPrefix}-branch`}
      isAllBranchesScope={selectedScope === "ALL"}
      effectiveBranchId={effectiveBranchId}
      effectiveBranch={
        matched
          ? matched
          : effectiveBranchName
            ? { code: "", name: effectiveBranchName }
            : null
      }
      activeBranches={activeBranches}
      onChange={onChangeBranch}
      showUnitName
      variant="sheet"
      className="sm:col-span-2"
    />
  );
}
