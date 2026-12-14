"use client";

import type { MemberCredentialSlipDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { createMember } from "@/lib/workspace/workspaceClient";
import { useMemberRoleSelection } from "../shared/useMemberRoleSelection";
import type { ActiveBranchOption } from "../types";

type CredentialMethod = "EMAIL" | "DIRECT_STAFF_ID";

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
  const { selectedRoleIds, setSelectedRoleIds, toggleRole, activeEvaluation } =
    useMemberRoleSelection();
  const [fullName, setFullName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [hasExportPerm, setHasExportPerm] = useState(false);
  const [credentialMethod, setCredentialMethod] = useState<CredentialMethod>("EMAIL");
  const [email, setEmail] = useState("");
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [posPin, setPosPin] = useState("");

  const effectiveBranchId = branchId || branches[0]?.id || "";
  // Fall back to EMAIL when the evaluated roles are not eligible for a direct Staff ID.
  const effectiveCredentialMethod: CredentialMethod =
    credentialMethod === "DIRECT_STAFF_ID" &&
    activeEvaluation !== null &&
    !activeEvaluation.direct_staff_id_eligible
      ? "EMAIL"
      : credentialMethod;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        createMember({
          full_name: fullName,
          branch_id: effectiveBranchId || null,
          role_ids: selectedRoleIds,
          has_export_permission: hasExportPerm,
          credential_method: effectiveCredentialMethod,
          email: effectiveCredentialMethod === "EMAIL" ? email : undefined,
          staff_id: effectiveCredentialMethod === "DIRECT_STAFF_ID" ? staffId : undefined,
          phone_number: phoneNumber.trim() || undefined,
          password,
          pos_pin: posPin || undefined,
        }),
      {
        errorFallback: "Failed to register new member.",
        onError: (res) => onError(res.data, "Failed to register new member."),
        onSuccess: async (res) => {
          setFullName("");
          setPhoneNumber("");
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
    phoneNumber,
    setPhoneNumber,
    selectedRoleIds,
    toggleRoleSelection: toggleRole,
    hasExportPerm,
    setHasExportPerm,
    activeEvaluation,
    credentialMethod: effectiveCredentialMethod,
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
