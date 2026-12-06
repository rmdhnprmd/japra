"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { Copy, Lock } from "lucide-react";
import { useCallback, useMemo, useState, useTransition } from "react";
import { DuplicateRoleForm } from "@/components/erp/roles/DuplicateRoleForm";
import { BRANCH_BUILT_IN_OPTIONS, markerBadgeTone } from "@/components/erp/roles/markerStyles";
import { RoleListSidebar } from "@/components/erp/roles/RoleListSidebar";
import { RolePermissionInspector } from "@/components/erp/roles/RolePermissionInspector";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import {
  deleteCustomRole,
  fetchRolesAndPermissions,
  updateCustomRole,
} from "@/lib/workspace/workspaceClient";

function RolesAndPermissionsContent() {
  const feedback = useErpFeedback();
  const [data, setData] = useState<RolesIndexResponseDto | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [duplicateBaseCode, setDuplicateBaseCode] = useState<string | null>(null);

  const { handleApiError } = feedback;

  const loadRoles = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchRolesAndPermissions();
      if (!isCurrent()) return;
      if (res.ok) {
        setData(res.data);
        setSelectedRoleId((prev) => prev ?? res.data.roles[0]?.id ?? null);
      } else {
        handleApiError(res.data, "Failed to load roles and permissions.");
      }
    },
    [handleApiError],
  );

  const { loading, reload: loadData } = useErpAsyncLoad(loadRoles);

  const selectedRole: RoleSummaryDto | null = useMemo(
    () => data?.roles.find((r) => r.id === selectedRoleId) ?? null,
    [data, selectedRoleId],
  );

  const branchAssignablePermissions = useMemo(
    () => (data?.permission_catalog ?? []).filter((p) => !p.is_tenant_exclusive),
    [data],
  );

  function handleSaveCustomRolePermissions(role: RoleSummaryDto, nextCodes: string[]) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await updateCustomRole(role.id, { permission_codes: nextCodes });
      if (!res.ok) {
        feedback.handleApiError(res.data, "Failed to update custom role permissions.");
        return;
      }
      feedback.setNotice(`Updated permissions for ${role.name} and refreshed member access.`);
      await loadData();
    });
  }

  function handleDeleteCustomRole(role: RoleSummaryDto) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await deleteCustomRole(role.id);
      if (!res.ok) {
        feedback.handleApiError(res.data, "Failed to delete custom role.");
        return;
      }
      feedback.setNotice(`Deleted custom role ${role.name}.`);
      setSelectedRoleId(null);
      await loadData();
    });
  }

  const defaultBaseCode =
    selectedRole?.base_built_in_code &&
    BRANCH_BUILT_IN_OPTIONS.some((b) => b.code === selectedRole.base_built_in_code)
      ? selectedRole.base_built_in_code
      : "WAREHOUSE_STAFF";

  return (
    <div className="space-y-6">
      <ErpPageHeader
        title="Roles & Permissions"
        description="Eight built-in branch roles are immutable. Duplicate a built-in role to create a custom role while preserving all 9 SoD task markers."
        actions={
          <button
            type="button"
            onClick={() => {
              feedback.clearFeedback();
              setDuplicateBaseCode(defaultBaseCode);
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
          >
            <Copy className="size-3.5" aria-hidden />
            <span>Duplicate to Custom Role</span>
            {data && !data.can_create_custom_roles ? <Lock className="size-3.5" aria-hidden /> : null}
          </button>
        }
      />

      <ErpPageSheet sheetClassName="space-y-6">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-[11px]">
          <span className="mr-1 font-mono text-[10.5px] uppercase text-muted">9 Task Markers:</span>
          {(data?.task_markers ?? []).map((marker) => (
            <ErpStatusBadge
              key={marker}
              tone={markerBadgeTone(marker)}
              className="px-2.5 py-0.5 text-[10.5px] font-medium"
            >
              {marker}
            </ErpStatusBadge>
          ))}
        </div>

        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {duplicateBaseCode ? (
          <DuplicateRoleForm
            key={duplicateBaseCode}
            initialBaseCode={duplicateBaseCode}
            roles={data?.roles ?? []}
            branchAssignablePermissions={branchAssignablePermissions}
            onClose={() => setDuplicateBaseCode(null)}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onCreated={async (createdRoleId) => {
              setDuplicateBaseCode(null);
              feedback.setNotice("Custom role created with inherited SoD task markers.");
              await loadData();
              if (createdRoleId) setSelectedRoleId(createdRoleId);
            }}
          />
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <RoleListSidebar
            roles={data?.roles ?? []}
            selectedRoleId={selectedRoleId}
            loading={loading}
            onSelect={setSelectedRoleId}
          />
          <RolePermissionInspector
            role={selectedRole}
            branchAssignablePermissions={branchAssignablePermissions}
            isPending={isPending}
            onSavePermissions={handleSaveCustomRolePermissions}
            onDeleteRole={handleDeleteCustomRole}
          />
        </div>
      </ErpPageSheet>
    </div>
  );
}

export default function RolesAndPermissionsPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Roles & Permissions."
    >
      <RolesAndPermissionsContent />
    </ErpRouteGuard>
  );
}
