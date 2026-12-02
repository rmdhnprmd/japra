import type { WorkspaceContextDto } from "@japra/api-contract";
import {
  getActiveModuleBranches,
  resolveEffectiveModuleBranchId,
  type ActiveModuleBranch,
} from "@/components/erp/shared/utils/moduleBranchScope";

export type ActiveInventoryBranch = ActiveModuleBranch;

/**
 * Lists all ACTIVE branches across the tenant that have the inventory module enabled.
 */
export function getActiveInventoryBranches(
  context: WorkspaceContextDto | null,
): ActiveInventoryBranch[] {
  return getActiveModuleBranches(context, "INVENTORY");
}

/**
 * Resolves the effective branch ID for mutations: honors explicit sidebar branch scope,
 * otherwise falls back to the manually selected branch, user's assigned branch, or first active branch.
 */
export function resolveEffectiveInventoryBranchId(
  context: WorkspaceContextDto | null,
  selectedScope: string,
  manualBranchId: string,
  activeBranches: ActiveInventoryBranch[],
): string {
  return resolveEffectiveModuleBranchId(
    context,
    selectedScope,
    manualBranchId,
    activeBranches,
  );
}
