"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { Lock, PenLine, Shield, Trash2 } from "lucide-react";
import {
  ErpButton,
  ErpCheckbox,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { markerBadgeTone } from "./markerStyles";

interface RolePermissionInspectorProps {
  role: RoleSummaryDto | null;
  branchAssignablePermissions: RolesIndexResponseDto["permission_catalog"];
  isPending: boolean;
  onSavePermissions: (role: RoleSummaryDto, nextCodes: string[]) => void;
  onDeleteRole: (role: RoleSummaryDto) => void;
}

export function RolePermissionInspector({
  role,
  branchAssignablePermissions,
  isPending,
  onSavePermissions,
  onDeleteRole,
}: RolePermissionInspectorProps) {
  if (!role) {
    return <ErpStatusBox message="Select a role on the left to inspect its permissions and SoD task markers." />;
  }

  const activeCodes = (role.permissions ?? []).map((p) => p.code);
  const displayedPermissions = role.is_built_in
    ? role.permissions ?? []
    : branchAssignablePermissions;

  return (
    <ErpFormSectionCard
      className="space-y-4"
      headerClassName="items-start gap-3"
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-display text-lg font-semibold text-ink">{role.name}</span>
          {role.is_built_in ? (
            <ErpStatusBadge tone="neutral" className="text-muted">
              <Lock className="size-3" aria-hidden />
              Built-in (Immutable)
            </ErpStatusBadge>
          ) : (
            <ErpStatusBadge tone="lavender">
              Custom · Base: {role.base_built_in_code}
            </ErpStatusBadge>
          )}
          {role.requires_signature ? (
            <ErpStatusBadge tone="mint">
              <PenLine className="size-3" aria-hidden />
              Document Signature Active
            </ErpStatusBadge>
          ) : null}
        </span>
      }
      description={
        <>
          Code: {role.code} · {role.permissions?.length ?? 0} active permissions
          {role.requires_signature ? " · Members configure signatures in Profile > Settings" : ""}
        </>
      }
      descriptionClassName="mt-1 font-mono"
      actions={
        !role.is_built_in ? (
          <ErpButton
            variant="danger"
            size="sm"
            disabled={isPending}
            onClick={() => onDeleteRole(role)}
            className="font-medium"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>Delete Role</span>
          </ErpButton>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <Shield className="size-3.5 text-accent" aria-hidden />
            Locked to preserve SoD integrity
          </span>
        )
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {displayedPermissions.map((perm) => {
          const checked = activeCodes.includes(perm.code);

          return (
            <div
              key={perm.code}
              className="flex items-start justify-between gap-2 rounded-xl border border-line bg-bg/60 p-3 text-xs"
            >
              <div className="flex items-start gap-2">
                {!role.is_built_in ? (
                  <ErpCheckbox
                    disabled={isPending}
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? activeCodes.filter((c) => c !== perm.code)
                        : [...activeCodes, perm.code];
                      if (next.length > 0) {
                        onSavePermissions(role, next);
                      }
                    }}
                    className="mt-0.5"
                  />
                ) : null}
                <div>
                  <p className="font-medium text-ink">{perm.label}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted">
                    {perm.module} · {perm.code}
                  </p>
                </div>
              </div>
              <ErpStatusBadge
                tone={markerBadgeTone(perm.task_marker)}
                className="shrink-0 px-2 py-0.5 text-[10px] font-medium"
              >
                {perm.task_marker}
              </ErpStatusBadge>
            </div>
          );
        })}
      </div>
    </ErpFormSectionCard>
  );
}
