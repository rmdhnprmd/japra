import type { WorkspaceContextDto } from "@japra/api-contract";

export interface ActiveInventoryBranch {
  id: string;
  business_unit_id: string;
  code: string;
  name: string;
  unitName: string;
}

/**
 * Lists all ACTIVE branches across the tenant that have the inventory module enabled.
 */
export function getActiveInventoryBranches(
  context: WorkspaceContextDto | null,
): ActiveInventoryBranch[] {
  const units = context?.organization.business_units ?? [];
  return units.flatMap((unit) =>
    unit.branches
      .filter(
        (branch) =>
          branch.status === "ACTIVE" &&
          branch.active_modules.some((mod) => mod.toUpperCase() === "INVENTORY"),
      )
      .map((branch) => ({
        id: branch.id,
        business_unit_id: branch.business_unit_id,
        code: branch.code,
        name: branch.name,
        unitName: unit.name,
      })),
  );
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
  if (selectedScope !== "ALL") return selectedScope;
  if (manualBranchId && activeBranches.some((branch) => branch.id === manualBranchId)) {
    return manualBranchId;
  }
  return context?.user.branch_id ?? activeBranches[0]?.id ?? "";
}
