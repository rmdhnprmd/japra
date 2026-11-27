"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { Lock, PenLine, Shield, Trash2 } from "lucide-react";
import { markerPillClass } from "./markerStyles";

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
    return (
      <div className="rounded-2xl border border-line bg-surface p-5">
        <p className="text-xs text-muted">
          Select a role on the left to inspect its permissions and SoD task markers.
        </p>
      </div>
    );
  }

  const activeCodes = (role.permissions ?? []).map((p) => p.code);
  const displayedPermissions = role.is_built_in
    ? role.permissions ?? []
    : branchAssignablePermissions;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">{role.name}</h2>
              {role.is_built_in ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] text-muted">
                  <Lock className="size-3" aria-hidden />
                  Built-in (Immutable)
                </span>
              ) : (
                <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 font-mono text-[10px] text-[var(--tint-ink-lavender)]">
                  Custom · Base: {role.base_built_in_code}
                </span>
              )}
              {role.requires_signature ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-tint-mint px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--tint-ink-mint)]">
                  <PenLine className="size-3" aria-hidden />
                  Document Signature Active
                </span>
              ) : null}
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted">
              Code: {role.code} · {role.permissions?.length ?? 0} active permissions
              {role.requires_signature ? " · Members configure signatures in Profile > Settings" : ""}
            </p>
          </div>

          {!role.is_built_in ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onDeleteRole(role)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-ink"
            >
              <Trash2 className="size-3.5" aria-hidden />
              <span>Delete Role</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <Shield className="size-3.5 text-accent" aria-hidden />
              Locked to preserve SoD integrity
            </span>
          )}
        </div>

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
                    <input
                      type="checkbox"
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
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${markerPillClass(perm.task_marker)}`}
                >
                  {perm.task_marker}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
