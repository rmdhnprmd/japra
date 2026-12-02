"use client";

import type { MemberSummaryDto, RoleSummaryDto } from "@japra/api-contract";
import { ShieldCheck } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { MemberSodEvaluationBanner } from "@/components/erp/members/add-member/MemberSodEvaluationBanner";
import { MemberBranchSelect } from "@/components/erp/members/shared/MemberBranchSelect";
import { MemberRolePicker } from "@/components/erp/members/shared/MemberRolePicker";
import { useMemberRoleSelection } from "@/components/erp/members/shared/useMemberRoleSelection";
import type { ActiveBranchOption } from "@/components/erp/members/types";
import { ErpFormField } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateMember } from "@/lib/workspace/workspaceClient";

const ADMIN_ROLE_CODES = new Set(["TENANT_ADMIN", "CO_ADMIN"]);

const BRANCH_ASSIGNMENT_MESSAGE =
  "Select one active branch for this member. Branch operational roles require exactly one branch (1 Account = 1 Branch).";

interface EditMemberRolesModalProps {
  member: MemberSummaryDto;
  roles: RoleSummaryDto[];
  branches: ActiveBranchOption[];
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onUpdated: (member: MemberSummaryDto) => Promise<void> | void;
}

function errorCodeOf(data: unknown): string | null {
  if (data && typeof data === "object" && "code" in data) {
    const code = (data as { code: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

export function EditMemberRolesModal({
  member,
  roles,
  branches,
  open,
  onClose,
  onExited,
  onBeforeSubmit,
  onUpdated,
}: EditMemberRolesModalProps) {
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, { onBefore: onBeforeSubmit });

  const initialRoleIds = useMemo(() => member.roles.map((r) => r.id), [member.roles]);
  const { selectedRoleIds, toggleRole, activeEvaluation } = useMemberRoleSelection({
    initialRoleIds,
    enabled: open,
  });
  const [branchId, setBranchId] = useState("");

  const selectedHasAdmin = roles.some(
    (r) => selectedRoleIds.includes(r.id) && ADMIN_ROLE_CODES.has(r.code),
  );
  const needsBranch = member.branch === null && selectedRoleIds.length > 0 && !selectedHasAdmin;
  const isUnchanged = sameIds(selectedRoleIds, initialRoleIds);

  function handleToggleRole(roleId: string) {
    setLocalError(null);
    toggleRole(roleId);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (selectedRoleIds.length === 0) {
      setLocalError("Select at least one role.");
      return;
    }
    if (needsBranch && !branchId) {
      setLocalError(BRANCH_ASSIGNMENT_MESSAGE);
      return;
    }

    await runMutation(
      () =>
        updateMember(member.id, {
          role_ids: selectedRoleIds,
          ...(needsBranch ? { branch_id: branchId } : {}),
        }),
      {
        errorFallback: "Failed to update member roles.",
        onError: (res) => {
          // Shown after runMutation sets its generic message, so it wins.
          if (errorCodeOf(res.data) === "BRANCH_ASSIGNMENT_REQUIRED") {
            queueMicrotask(() => setLocalError(BRANCH_ASSIGNMENT_MESSAGE));
          }
        },
        onSuccess: () => onUpdated(member),
      },
    );
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-member-roles-title"
      panelClassName="w-full max-w-lg"
    >
      <ErpModalFrame
        titleId="edit-member-roles-title"
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-accent" aria-hidden />
            <span>Edit Member Roles</span>
          </span>
        }
        subtitle={`${member.full_name} · ${member.branch ? `${member.branch.name} (${member.branch.code})` : "All Branches (HQ)"}`}
        onClose={onClose}
        closeDisabled={isPending}
        closeIconOnly
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          <MemberRolePicker
            roles={roles}
            selectedRoleIds={selectedRoleIds}
            onToggle={handleToggleRole}
            label="Roles (Built-in / Custom)"
          >
            <p className="mt-2 text-[11px] text-muted">
              Changing roles bumps the member&apos;s access context, so open sessions refresh their
              permissions on the next request.
            </p>
          </MemberRolePicker>

          {needsBranch ? (
            <ErpFormField
              htmlFor="edit-member-branch"
              label="Branch Assignment (1 Account = 1 Branch)"
              size="compact"
              labelTone="muted"
              required
            >
              <MemberBranchSelect
                id="edit-member-branch"
                required
                branches={branches}
                value={branchId}
                onChange={(value) => {
                  setBranchId(value);
                  setLocalError(null);
                }}
                placeholder="Select a branch..."
                placeholderDisabled
              />
              <p className="mt-1 text-[11px] text-muted">
                This member has no branch yet. Without an admin role, they must belong to exactly
                one active branch.
              </p>
            </ErpFormField>
          ) : null}

          {activeEvaluation ? <MemberSodEvaluationBanner evaluation={activeEvaluation} /> : null}

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitDisabled={
              selectedRoleIds.length === 0 ||
              isUnchanged ||
              (needsBranch && !branchId) ||
              Boolean(activeEvaluation?.has_blocking_conflict)
            }
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Save Roles"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
