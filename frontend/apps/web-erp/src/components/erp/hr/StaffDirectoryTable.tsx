import type { HrEmployeeDto } from "@japra/api-contract";
import { KeyRound, Pencil } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface StaffDirectoryTableProps {
  employees: HrEmployeeDto[];
  salaryRestricted: boolean;
  canManageStaff: boolean;
  onEdit: (emp: HrEmployeeDto) => void;
  onResetCredentials: (emp: HrEmployeeDto) => void;
}

export function StaffDirectoryTable({
  employees,
  salaryRestricted,
  canManageStaff,
  onEdit,
  onResetCredentials,
}: StaffDirectoryTableProps) {
  return (
    <ErpTableShell
      head={
        <tr>
          <th className="px-4 py-3">Employee</th>
          <th className="px-4 py-3">Branch &amp; Scope</th>
          <th className="px-4 py-3">PTKP &amp; Tax Vault</th>
          {!salaryRestricted ? <th className="px-4 py-3">Base Salary &amp; Bank</th> : null}
          <th className="px-4 py-3">Leave &amp; Claims</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {employees.map((emp) => (
        <tr key={emp.id} className="hover:bg-surface-2/30">
          <td className="px-4 py-3">
            <p className="font-semibold text-ink">{emp.full_name}</p>
            <p className="font-mono text-[10.5px] text-muted">
              {emp.employee_code} · {emp.position_title ?? "-"} ({formatEnumLabel(emp.employment_type)})
            </p>
          </td>
          <td className="px-4 py-3">
            <p className="text-ink">{emp.branch_name ?? "HO / All"}</p>
            <p className="text-[11px] text-muted">
              {formatEnumLabel(emp.batch_scope)} · {formatEnumLabel(emp.status)}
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
                  <p className="font-mono font-semibold text-ink">{formatIdr(emp.monthly_base_salary)}</p>
                  <p className="font-mono text-[10.5px] text-muted">
                    {emp.bank_code ?? "-"} {emp.bank_account_number ?? ""}
                  </p>
                </>
              ) : (
                <ErpStatusBadge tone="surface" shape="rounded" mono={false} className="px-2 text-[10.5px]">
                  Redacted (Self / Executive)
                </ErpStatusBadge>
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
                    <ErpButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onEdit(emp)}
                      className="border-line px-2.5 py-1 text-[11px]"
                    >
                      <Pencil className="size-3" aria-hidden />
                      <span>Edit</span>
                    </ErpButton>
                  ) : null}
                  {emp.can_reset_credentials ? (
                    <ErpButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onResetCredentials(emp)}
                      className="border-warning/50 px-2.5 py-1 text-[11px] text-warning"
                    >
                      <KeyRound className="size-3" aria-hidden />
                      <span>Reset Credentials</span>
                    </ErpButton>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
    </ErpTableShell>
  );
}
