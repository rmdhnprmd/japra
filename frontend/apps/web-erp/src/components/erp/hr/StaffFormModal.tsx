"use client";

import type { HrEmployeeDto, UpsertEmployeePayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";

interface StaffFormModalProps {
  open: boolean;
  editing: HrEmployeeDto | null;
  branchId?: string;
  canEditSalary: boolean;
  isTa: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (payload: UpsertEmployeePayload, editingId?: string) => Promise<void>;
}

const PTKP_OPTIONS = [
  "TK/0",
  "TK/1",
  "TK/2",
  "TK/3",
  "K/0",
  "K/1",
  "K/2",
  "K/3",
  "K/I/0",
  "K/I/1",
  "K/I/2",
  "K/I/3",
] as const;

export function StaffFormModal({
  open,
  editing,
  branchId,
  canEditSalary,
  isTa,
  submitting,
  onClose,
  onExited,
  onSubmit,
}: StaffFormModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-2xl"
      ariaLabel={editing ? `Edit Staff · ${editing.full_name}` : "Add Employee Profile"}
    >
      <StaffFormModalContent
        key={editing?.id ?? "new"}
        editing={editing}
        branchId={branchId}
        canEditSalary={canEditSalary}
        isTa={isTa}
        submitting={submitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </ErpModal>
  );
}

function StaffFormModalContent({
  editing,
  branchId,
  canEditSalary,
  isTa,
  submitting,
  onClose,
  onSubmit,
}: Omit<StaffFormModalProps, "open" | "onExited">) {
  const [employeeCode, setEmployeeCode] = useState(editing?.employee_code ?? "");
  const [fullName, setFullName] = useState(editing?.full_name ?? "");
  const [contactEmail, setContactEmail] = useState(editing?.contact_email ?? "");
  const [phoneNumber, setPhoneNumber] = useState(editing?.phone_number ?? "");
  const [employmentType, setEmploymentType] = useState<
    "PERMANENT" | "CONTRACT" | "PROBATION" | "PART_TIME"
  >((editing?.employment_type as "PERMANENT") ?? "PERMANENT");
  const [positionTitle, setPositionTitle] = useState(editing?.position_title ?? "");
  const [department, setDepartment] = useState(editing?.department ?? "");
  const [ptkpStatus, setPtkpStatus] = useState(editing?.ptkp_status ?? "TK/0");
  const [monthlyBaseSalary, setMonthlyBaseSalary] = useState(
    editing?.monthly_base_salary !== null && editing?.monthly_base_salary !== undefined
      ? String(editing.monthly_base_salary)
      : "",
  );
  const [bankCode, setBankCode] = useState(editing?.bank_code ?? "BCA");
  const [bankAccountNumber, setBankAccountNumber] = useState(editing?.bank_account_number ?? "");
  const [bankAccountHolder, setBankAccountHolder] = useState(editing?.bank_account_holder ?? "");
  const [nik, setNik] = useState("");
  const [npwp, setNpwp] = useState("");
  const [annualLeaveQuota, setAnnualLeaveQuota] = useState(
    editing ? String(editing.annual_leave_quota) : "12",
  );
  const [isExecutive, setIsExecutive] = useState(editing?.is_executive ?? false);
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE" | "TERMINATED">(
    (editing?.status as "ACTIVE") ?? "ACTIVE",
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload: UpsertEmployeePayload = {
      ...(branchId ? { branch_id: branchId } : {}),
      ...(employeeCode.trim() ? { employee_code: employeeCode.trim() } : {}),
      full_name: fullName.trim(),
      contact_email: contactEmail.trim() || null,
      phone_number: phoneNumber.trim() || null,
      employment_type: employmentType,
      position_title: positionTitle.trim() || null,
      department: department.trim() || null,
      annual_leave_quota: Number(annualLeaveQuota || "12"),
      ...(editing ? { status } : {}),
    };

    if (canEditSalary) {
      payload.ptkp_status = ptkpStatus;
      if (monthlyBaseSalary.trim() !== "") {
        payload.monthly_base_salary = Number(monthlyBaseSalary);
      }
      payload.bank_code = bankCode.trim() || null;
      payload.bank_account_number = bankAccountNumber.trim() || null;
      payload.bank_account_holder = bankAccountHolder.trim() || null;
      if (nik.trim()) payload.nik = nik.trim();
      if (npwp.trim()) payload.npwp = npwp.trim();
      if (isTa) {
        payload.is_executive = isExecutive;
      }
    }

    await onSubmit(payload, editing?.id);
  }

  return (
    <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            {editing ? `Edit Staff · ${editing.full_name}` : "Add Employee Profile"}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-ink">Employee Code (auto-generated if blank)</label>
              <input
                type="text"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                disabled={Boolean(editing)}
                placeholder="EMP-0001"
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Job Title</label>
              <input
                type="text"
                value={positionTitle}
                onChange={(e) => setPositionTitle(e.target.value)}
                placeholder="Cashier, Supervisor, or Accountant"
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Operations, Warehouse, or Finance"
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Employment Type</label>
              <select
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(e.target.value as "PERMANENT" | "CONTRACT" | "PROBATION" | "PART_TIME")
                }
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              >
                <option value="PERMANENT">Permanent</option>
                <option value="CONTRACT">Contract</option>
                <option value="PROBATION">Probation</option>
                <option value="PART_TIME">Part-Time</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-ink">Annual Leave Quota (Days)</label>
              <input
                type="number"
                min={0}
                max={60}
                value={annualLeaveQuota}
                onChange={(e) => setAnnualLeaveQuota(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Contact Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Phone / WhatsApp</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            {editing ? (
              <div>
                <label className="block font-medium text-ink">Employment Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE" | "TERMINATED")}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="TERMINATED">Terminated</option>
                </select>
              </div>
            ) : null}
          </div>

          {canEditSalary ? (
            <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Compensation, Bank, &amp; Encrypted Tax Vault (Hidden from Branch Managers)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-ink">Monthly Base Salary (IDR)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={monthlyBaseSalary}
                    onChange={(e) => setMonthlyBaseSalary(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">PTKP Status</label>
                  <select
                    value={ptkpStatus}
                    onChange={(e) => setPtkpStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                  >
                    {PTKP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-ink">Bank Code</label>
                  <input
                    type="text"
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    placeholder="BCA / BRI / MANDIRI"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">Bank Account Number</label>
                  <input
                    type="text"
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">Account Holder Name</label>
                  <input
                    type="text"
                    value={bankAccountHolder}
                    onChange={(e) => setBankAccountHolder(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">
                    New NIK {editing?.nik_masked ? `(${editing.nik_masked})` : "(Encrypted)"}
                  </label>
                  <input
                    type="text"
                    value={nik}
                    onChange={(e) => setNik(e.target.value)}
                    placeholder="Leave blank to keep unchanged"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">
                    New NPWP {editing?.npwp_masked ? `(${editing.npwp_masked})` : "(Encrypted)"}
                  </label>
                  <input
                    type="text"
                    value={npwp}
                    onChange={(e) => setNpwp(e.target.value)}
                    placeholder="Leave blank to keep unchanged"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
              </div>
              {isTa ? (
                <label className="flex items-center gap-2 pt-1 font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={isExecutive}
                    onChange={(e) => setIsExecutive(e.target.checked)}
                  />
                  <span>Mark as Executive (auto-split into EXECUTIVE_OFFICER sub-batch)</span>
                </label>
              ) : null}
            </div>
          ) : (
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-[11.5px] text-ink">
              Base salary, NIK/NPWP, and bank account data are restricted for your role.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Employee"}
            </button>
          </div>
        </form>
      </div>
  );
}
