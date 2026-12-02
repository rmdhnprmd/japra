"use client";

import type { DeputyAssignmentListItemDto, MemberSummaryDto } from "@japra/api-contract";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { createDeputyAssignment, revokeDeputyAssignment } from "@/lib/workspace/workspaceClient";
import { AssignDeputyForm } from "./AssignDeputyForm";
import { DeputyHistoryList } from "./DeputyHistoryList";

interface DeputyManagementTabProps {
  members: MemberSummaryDto[];
  deputies: DeputyAssignmentListItemDto[];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function DeputyManagementTab({
  members,
  deputies,
  onBeforeAction,
  onError,
  onSuccess,
}: DeputyManagementTabProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });

  const eligibleDeputies = members.filter(
    (m) =>
      m.status === "ACTIVE" &&
      !m.roles.some((r) => r.code === "TENANT_ADMIN" || r.code === "CO_ADMIN") &&
      !(m.roles.length === 1 && m.roles[0].code === "CASHIER"),
  );

  function handleAssignDeputy(
    payload: Parameters<typeof createDeputyAssignment>[0],
  ): Promise<boolean> {
    return runMutation(() => createDeputyAssignment(payload), {
      errorFallback: "Failed to assign deputy approver.",
      onError: (res) => onError(res.data, "Failed to assign deputy approver."),
      onSuccess: () => onSuccess("Deputy approver assigned."),
    });
  }

  async function handleRevokeDeputy(deputyId: string) {
    await runMutation(() => revokeDeputyAssignment(deputyId), {
      errorFallback: "Failed to revoke deputy delegation.",
      onError: (res) => onError(res.data, "Failed to revoke deputy delegation."),
      onSuccess: () => onSuccess("Deputy approver delegation revoked."),
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <AssignDeputyForm
        eligibleDeputies={eligibleDeputies}
        isPending={isPending}
        onAssign={handleAssignDeputy}
      />
      <DeputyHistoryList
        deputies={deputies}
        isPending={isPending}
        onRevoke={handleRevokeDeputy}
      />
    </div>
  );
}
