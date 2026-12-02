"use client";

import type {
  HrEmployeeDto,
  ResetStaffCredentialsPayload,
  UpsertEmployeePayload,
} from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { ResetCredentialsModal } from "@/components/erp/hr/staff/ResetCredentialsModal";
import { StaffDirectoryTable } from "@/components/erp/hr/staff/StaffDirectoryTable";
import { StaffFormModal } from "@/components/erp/hr/staff/StaffFormModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  createHrEmployee,
  fetchHrStaff,
  resetStaffCredentials,
  updateHrEmployee,
} from "@/lib/workspace/workspaceClient";

export function StaffWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [salaryRestricted, setSalaryRestricted] = useState(false);
  const staffModal = useOverlayTarget<{ editing: HrEmployeeDto | null }>();
  const resetModal = useOverlayTarget<HrEmployeeDto>();

  const isTa = Boolean(context?.user.is_tenant_admin);
  const canManageStaff = hasWorkspacePermission(context, "hr.manage_staff");
  const canEditSalary =
    isTa ||
    (hasWorkspacePermission(context, "hr.payroll_draft") &&
      !Boolean(context?.user.roles?.includes("BRANCH_MANAGER")));

  const loadStaff = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchHrStaff(branchParam);
      if (!isCurrent()) return;
      if (!res.ok || !res.data) {
        handleApiError(res.data, "Failed to load staff directory.");
        return;
      }
      setEmployees(res.data.data);
      setSalaryRestricted(res.data.salary_access_restricted);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadStaff);

  async function handleSaveEmployee(payload: UpsertEmployeePayload, editingId?: string) {
    await runMutation(
      () => (editingId ? updateHrEmployee(editingId, payload) : createHrEmployee(payload)),
      {
        errorFallback: "Failed to save employee profile.",
        successNotice: editingId ? "Employee profile updated." : "New employee registered.",
        onSuccess: async () => {
          staffModal.close();
          await reload();
        },
      },
    );
  }

  async function handleResetCreds(employeeId: string, payload: ResetStaffCredentialsPayload) {
    await runMutation(() => resetStaffCredentials(employeeId, payload), {
      errorFallback: "Failed to reset non-email staff credentials.",
      onSuccess: async (res) => {
        resetModal.close();
        feedback.setNotice(
          `Reset credentials for ${res.data?.full_name ?? "staff"} and revoked ${res.data?.revoked_sessions_count ?? 0} active sessions.`,
        );
        await reload();
      },
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Staff Directory, Compensation & Credential Reset"
      description="Manage branch staff profiles with automatic Branch Manager salary redaction, an encrypted NIK/NPWP vault, and non-email credential resets."
      headerActions={
        canManageStaff ? (
          <ErpButton
            variant="cta"
            onClick={() => staffModal.openWith({ editing: null })}
            className="px-4 py-2.5"
          >
            <Plus className="size-4" aria-hidden />
            <span>Add Employee</span>
          </ErpButton>
        ) : undefined
      }
      subNav={<HrSubNav />}
      feedback={feedback}
      beforeContent={
        salaryRestricted ? (
          <ErpCallout tone="caution">
            Branch Manager / Deputy Privacy Mode: Base salaries, bank accounts, and compensation allowances stay hidden. You can still manage operational profiles and reset non-email cashier or field staff credentials.
          </ErpCallout>
        ) : null
      }
      loading={loading}
      loadingMessage="Loading employee directory..."
      className="space-y-6"
      overlays={
        <>
          <StaffFormModal
            open={staffModal.open}
            editing={staffModal.target?.editing ?? null}
            branchId={branchParam}
            canEditSalary={
              canEditSalary &&
              (!staffModal.target?.editing || staffModal.target.editing.salary_visible || isTa)
            }
            isTa={isTa}
            submitting={submitting}
            onClose={staffModal.close}
            onExited={staffModal.clear}
            onSubmit={handleSaveEmployee}
          />

          <ResetCredentialsModal
            open={resetModal.open}
            employee={resetModal.target}
            isTa={isTa}
            submitting={submitting}
            onClose={resetModal.close}
            onExited={resetModal.clear}
            onSubmit={handleResetCreds}
          />
        </>
      }
    >
      {employees.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No employee profiles in this branch yet." />
        )
      ) : (
        <StaffDirectoryTable
          employees={employees}
          salaryRestricted={salaryRestricted}
          canManageStaff={canManageStaff}
          onEdit={(editing) => staffModal.openWith({ editing })}
          onResetCredentials={(emp) => resetModal.openWith(emp)}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
