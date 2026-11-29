"use client";

import type { MemberCredentialSlipDto, RoleEvaluationResultDto } from "@japra/api-contract";
import { useEffect, useState, type FormEvent } from "react";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { createMember, evaluateMemberRoles } from "@/lib/workspace/workspaceClient";
import type { ActiveBranchOption } from "./types";

interface UseAddMemberFormParams {
  branches: ActiveBranchOption[];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: (slip: MemberCredentialSlipDto | null) => Promise<void> | void;
}

export function useAddMemberForm({
  branches,
  onBeforeSubmit,
  onError,
  onCreated,
}: UseAddMemberFormParams) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [fullName, setFullName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [hasExportPerm, setHasExportPerm] = useState(false);
  const [evaluation, setEvaluation] = useState<RoleEvaluationResultDto | null>(null);
  const [credentialMethod, setCredentialMethod] = useState<"EMAIL" | "DIRECT_STAFF_ID">("EMAIL");
  const [email, setEmail] = useState("");
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [posPin, setPosPin] = useState("");

  const effectiveBranchId = branchId || branches[0]?.id || "";
  const activeEvaluation = selectedRoleIds.length === 0 ? null : evaluation;

  useEffect(() => {
    if (selectedRoleIds.length === 0) return;
    let active = true;
    void (async () => {
      const res = await evaluateMemberRoles({ role_ids: selectedRoleIds });
      if (active && res.ok) {
        setEvaluation(res.data);
        if (!res.data.direct_staff_id_eligible && credentialMethod === "DIRECT_STAFF_ID") {
          setCredentialMethod("EMAIL");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedRoleIds, credentialMethod]);

  function toggleRoleSelection(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        createMember({
          full_name: fullName,
          branch_id: effectiveBranchId || null,
          role_ids: selectedRoleIds,
          has_export_permission: hasExportPerm,
          credential_method: credentialMethod,
          email: credentialMethod === "EMAIL" ? email : undefined,
          staff_id: credentialMethod === "DIRECT_STAFF_ID" ? staffId : undefined,
          password,
          pos_pin: posPin || undefined,
        }),
      {
        errorFallback: "Failed to register new member.",
        onError: (res) => onError(res.data, "Failed to register new member."),
        onSuccess: async (res) => {
          setFullName("");
          setEmail("");
          setStaffId("");
          setPassword("");
          setPosPin("");
          setSelectedRoleIds([]);
          await onCreated(res.data.credential_slip ?? null);
        },
      },
    );
  }

  return {
    isPending,
    fullName,
    setFullName,
    effectiveBranchId,
    setBranchId,
    selectedRoleIds,
    toggleRoleSelection,
    hasExportPerm,
    setHasExportPerm,
    activeEvaluation,
    credentialMethod,
    setCredentialMethod,
    email,
    setEmail,
    staffId,
    setStaffId,
    password,
    setPassword,
    posPin,
    setPosPin,
    handleSubmit,
  };
}
