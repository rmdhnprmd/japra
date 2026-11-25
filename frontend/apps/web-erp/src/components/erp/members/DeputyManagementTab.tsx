"use client";

import type { DeputyAssignmentListItemDto, MemberSummaryDto } from "@japra/api-contract";
import { useTransition } from "react";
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
  const [isPending, startTransition] = useTransition();

  const eligibleDeputies = members.filter(
    (m) =>
      m.status === "ACTIVE" &&
      !m.roles.some((r) => r.code === "TENANT_ADMIN" || r.code === "CO_ADMIN") &&
      !(m.roles.length === 1 && m.roles[0].code === "CASHIER"),
  );

  function handleAssignDeputy(
    payload: Parameters<typeof createDeputyAssignment>[0],
  ): Promise<boolean> {
    onBeforeAction();
    return new Promise((resolve) => {
      startTransition(async () => {
        const res = await createDeputyAssignment(payload);
        if (!res.ok) {
          onError(res.data, "Gagal menunjuk Deputy Approver.");
          resolve(false);
          return;
        }
        await onSuccess("Deputy Approver berhasil ditunjuk.");
        resolve(true);
      });
    });
  }

  function handleRevokeDeputy(deputyId: string) {
    onBeforeAction();
    startTransition(async () => {
      const res = await revokeDeputyAssignment(deputyId);
      if (!res.ok) {
        onError(res.data, "Gagal mencabut delegasi Deputy.");
        return;
      }
      await onSuccess("Delegasi Deputy Approver dicabut.");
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
