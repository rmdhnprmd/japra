"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { Copy, Lock } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { DuplicateRoleForm } from "@/components/erp/roles/DuplicateRoleForm";
import { BRANCH_BUILT_IN_OPTIONS, markerPillClass } from "@/components/erp/roles/markerStyles";
import { RoleListSidebar } from "@/components/erp/roles/RoleListSidebar";
import { RolePermissionInspector } from "@/components/erp/roles/RolePermissionInspector";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  deleteCustomRole,
  fetchRolesAndPermissions,
  updateCustomRole,
} from "@/lib/workspace/workspaceClient";

export default function RolesAndPermissionsPage() {
  const feedback = useErpFeedback();
  const [data, setData] = useState<RolesIndexResponseDto | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [duplicateBaseCode, setDuplicateBaseCode] = useState<string | null>(null);

  const { handleApiError } = feedback;

  const loadData = useCallback(async () => {
    const res = await fetchRolesAndPermissions();
    if (res.ok) {
      setData(res.data);
      setSelectedRoleId((prev) => prev ?? res.data.roles[0]?.id ?? null);
    } else {
      handleApiError(res.data, "Gagal memuat katalog peran & izin.");
    }
    setLoading(false);
  }, [handleApiError]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchRolesAndPermissions();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        setSelectedRoleId((prev) => prev ?? res.data.roles[0]?.id ?? null);
      } else {
        handleApiError(res.data, "Gagal memuat katalog peran & izin.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [handleApiError]);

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
        feedback.handleApiError(res.data, "Gagal memperbarui izin peran kustom.");
        return;
      }
      feedback.setNotice(`Izin peran ${role.name} diperbarui (context_version anggota dinaikkan).`);
      await loadData();
    });
  }

  function handleDeleteCustomRole(role: RoleSummaryDto) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await deleteCustomRole(role.id);
      if (!res.ok) {
        feedback.handleApiError(res.data, "Gagal menghapus peran kustom.");
        return;
      }
      feedback.setNotice(`Peran kustom ${role.name} dihapus.`);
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
        eyebrow="Workspace · RBAC & SoD"
        title="Roles & Permissions"
        description="Delapan peran cabang bawaan bersifat imutabel. Peran kustom wajib dibuat lewat duplikasi peran bawaan agar 9 penanda tugas SoD tetap utuh."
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

      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-3 text-[11px]">
        <span className="mr-1 font-mono text-[10.5px] uppercase text-muted">9 Task Markers:</span>
        {(data?.task_markers ?? []).map((marker) => (
          <span
            key={marker}
            className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-medium ${markerPillClass(marker)}`}
          >
            {marker}
          </span>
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
            feedback.setNotice("Peran kustom berhasil dibuat dengan pewarisan penanda tugas SoD.");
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
    </div>
  );
}
