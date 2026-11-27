"use client";

import type {
  HrEmployeeDto,
  ResetStaffCredentialsPayload,
  UpsertEmployeePayload,
} from "@japra/api-contract";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { ResetCredentialsModal } from "@/components/erp/hr/ResetCredentialsModal";
import { StaffFormModal } from "@/components/erp/hr/StaffFormModal";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { hasWorkspacePermission, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createHrEmployee,
  fetchHrStaff,
  resetStaffCredentials,
  updateHrEmployee,
} from "@/lib/workspace/workspaceClient";

export function StaffWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [salaryRestricted, setSalaryRestricted] = useState(false);
  const staffModal = useOverlayTarget<{ editing: HrEmployeeDto | null }>();
  const resetModal = useOverlayTarget<HrEmployeeDto>();

  const branchParam = resolveBranchParam(selectedScope);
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
        onSuccess: async () => {
          staffModal.close();
          feedback.setNotice(
            editingId ? "Employee profile updated." : "New employee registered.",
          );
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ErpPageHeader
          eyebrow="HR & People Operations"
          title="Staff Directory, Compensation & Credential Reset"
          description="Manage branch staff profiles with automatic Branch Manager salary redaction, an encrypted NIK/NPWP vault, and non-email credential resets."
        />
        {canManageStaff ? (
          <button
            type="button"
            onClick={() => staffModal.openWith({ editing: null })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Plus className="size-4" aria-hidden />
            <span>Add Employee</span>
          </button>
        ) : null}
      </div>

      <HrSubNav />

      {salaryRestricted ? (
        <div className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-ink">
          Branch Manager / Deputy Privacy Mode: Base salaries, bank accounts, and compensation allowances stay hidden. You can still manage operational profiles and reset non-email cashier or field staff credentials.
        </div>
      ) : null}

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <ErpStatusBox message="Loading employee directory..." />
      ) : employees.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No employee profiles in this branch yet." />
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Branch &amp; Scope</th>
                <th className="px-4 py-3">PTKP &amp; Tax Vault</th>
                {!salaryRestricted ? <th className="px-4 py-3">Base Salary &amp; Bank</th> : null}
                <th className="px-4 py-3">Leave &amp; Claims</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-surface-2/30">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{emp.full_name}</p>
                    <p className="font-mono text-[10.5px] text-muted">
                      {emp.employee_code} · {emp.position_title ?? "-"} ({emp.employment_type})
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-ink">{emp.branch_name ?? "HO / All"}</p>
                    <p className="font-mono text-[10.5px] text-muted">
                      {emp.batch_scope} · {emp.status}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-muted">
                    <p className="text-ink">{emp.ptkp_status}</p>
                    <p>NIK: {emp.nik_masked ?? "-"}</p>
                    <p>NPWP: {emp.npwp_masked ?? "-"}</p>
                  </td>
                  {!salaryRestricted ? (
                    <td className="px-4 py-3">
                      {emp.salary_visible && emp.monthly_base_salary !== null ? (
                        <>
                          <p className="font-mono font-semibold text-ink">
                            {formatIdr(emp.monthly_base_salary)}
                          </p>
                          <p className="font-mono text-[10.5px] text-muted">
                            {emp.bank_code ?? "-"} {emp.bank_account_number ?? ""}
                          </p>
                        </>
                      ) : (
                        <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted">
                          REDACTED (Self / Executive)
                        </span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 text-xs">
                    <p className="text-ink">
                      Leave left: <strong>{emp.annual_leave_remaining}</strong>/{emp.annual_leave_quota}d
                    </p>
                    {emp.open_shortage_claim_balance > 0 ? (
                      <p className="font-mono text-[10.5px] text-warning">
                        Cashier claim: {formatIdr(emp.open_shortage_claim_balance)}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {canManageStaff && (emp.salary_visible || salaryRestricted) ? (
                        <button
                          type="button"
                          onClick={() => staffModal.openWith({ editing: emp })}
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-ink hover:border-accent"
                        >
                          <Pencil className="size-3" aria-hidden />
                          <span>Edit</span>
                        </button>
                      ) : null}
                      {emp.can_reset_credentials ? (
                        <button
                          type="button"
                          onClick={() => resetModal.openWith(emp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-warning/50 px-2.5 py-1 text-[11px] font-medium text-warning"
                        >
                          <KeyRound className="size-3" aria-hidden />
                          <span>Reset Credentials</span>
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
    </div>
  );
}
