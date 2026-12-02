"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { resolveBranchParam } from "./erpPermissions";

export interface ActiveModuleBranch {
  id: string;
  business_unit_id: string;
  code: string;
  name: string;
  unitName: string;
}

export interface EffectiveBranchInfo {
  id: string;
  business_unit_id: string | null;
  code: string;
  name: string;
  unitName: string;
}

/**
 * Lists all ACTIVE branches across the tenant, optionally filtered to branches
 * that have a specific module enabled (case-insensitive).
 */
export function getActiveModuleBranches(
  context: WorkspaceContextDto | null,
  requiredModule?: string,
): ActiveModuleBranch[] {
  const units = context?.organization.business_units ?? [];
  const normalizedModule = requiredModule?.toUpperCase();

  return units.flatMap((unit) =>
    unit.branches
      .filter(
        (branch) =>
          branch.status === "ACTIVE" &&
          (!normalizedModule ||
            branch.active_modules.some((mod) => mod.toUpperCase() === normalizedModule)),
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
export function resolveEffectiveModuleBranchId(
  context: WorkspaceContextDto | null,
  selectedScope: string,
  manualBranchId: string,
  activeBranches: ActiveModuleBranch[],
): string {
  if (selectedScope !== "ALL") return selectedScope;
  if (manualBranchId && activeBranches.some((branch) => branch.id === manualBranchId)) {
    return manualBranchId;
  }
  return context?.user.branch_id ?? activeBranches[0]?.id ?? "";
}

/**
 * Resolves display metadata for the effective branch from active module branches
 * or the authenticated user's assigned branch fallback.
 */
export function resolveEffectiveBranchInfo(
  context: WorkspaceContextDto | null,
  effectiveBranchId: string,
  activeBranches: ActiveModuleBranch[],
): EffectiveBranchInfo | null {
  const matched = activeBranches.find((branch) => branch.id === effectiveBranchId);
  if (matched) return matched;

  const userBranch = context?.user.branch;
  if (userBranch && userBranch.id === effectiveBranchId) {
    return {
      id: userBranch.id,
      business_unit_id: userBranch.business_unit_id,
      code: userBranch.code,
      name: userBranch.name,
      unitName: "",
    };
  }

  return null;
}

/**
 * Manages branch scope resolution for ERP create forms and module workspaces.
 */
export function useModuleBranchScope(requiredModule?: string) {
  const { context, selectedScope } = useWorkspaceContext();
  const [manualBranchId, setManualBranchId] = useState("");

  const activeBranches = useMemo(
    () => getActiveModuleBranches(context, requiredModule),
    [context, requiredModule],
  );

  const effectiveBranchId = useMemo(
    () =>
      resolveEffectiveModuleBranchId(context, selectedScope, manualBranchId, activeBranches),
    [context, selectedScope, manualBranchId, activeBranches],
  );

  const effectiveBranch = useMemo(
    () => resolveEffectiveBranchInfo(context, effectiveBranchId, activeBranches),
    [context, effectiveBranchId, activeBranches],
  );

  return {
    context,
    selectedScope,
    isAllBranchesScope: selectedScope === "ALL",
    branchParam: resolveBranchParam(selectedScope),
    activeBranches,
    effectiveBranchId,
    effectiveBranch,
    setManualBranchId,
  };
}
