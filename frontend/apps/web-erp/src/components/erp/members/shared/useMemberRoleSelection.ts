"use client";

import type { RoleEvaluationResultDto } from "@japra/api-contract";
import { useEffect, useState } from "react";
import { evaluateMemberRoles } from "@/lib/workspace/workspaceClient";

interface UseMemberRoleSelectionOptions {
  initialRoleIds?: string[];
  /** Skip live SoD evaluation while false (e.g. a closed modal). */
  enabled?: boolean;
}

/** Selected role ids plus the live SoD evaluation for that selection. */
export function useMemberRoleSelection({
  initialRoleIds = [],
  enabled = true,
}: UseMemberRoleSelectionOptions = {}) {
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(initialRoleIds);
  const [evaluation, setEvaluation] = useState<RoleEvaluationResultDto | null>(null);

  useEffect(() => {
    if (!enabled || selectedRoleIds.length === 0) return;
    let active = true;
    void (async () => {
      const res = await evaluateMemberRoles({ role_ids: selectedRoleIds });
      if (active && res.ok) setEvaluation(res.data);
    })();
    return () => {
      active = false;
    };
  }, [enabled, selectedRoleIds]);

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  }

  return {
    selectedRoleIds,
    setSelectedRoleIds,
    toggleRole,
    activeEvaluation: selectedRoleIds.length === 0 ? null : evaluation,
  };
}
