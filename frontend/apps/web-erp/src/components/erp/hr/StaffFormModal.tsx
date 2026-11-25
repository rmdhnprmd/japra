"use client";

import type { HrEmployeeDto, UpsertEmployeePayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface StaffFormModalProps {
  editing: HrEmployeeDto | null;
  branchId?: string;
  canEditSalary: boolean;
  isTa: boolean;
  submitting: boolean;
  onClose: () => void;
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
  editing,
  branchId,
  canEditSalary,
  isTa,
  submitting,
  onClose,
  onSubmit,
}: StaffFormModalProps) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            {editing ? `Edit Staf · ${editing.full_name}` : "Tambah Profil Karyawan"}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-ink">Kode Karyawan (opsional auto)</label>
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
              <label className="block font-medium text-ink">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Jabatan</label>
              <input
                type="text"
                value={positionTitle}
                onChange={(e) => setPositionTitle(e.target.value)}
                placeholder="Kasir / Supervisor / Akuntan"
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Departemen</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Operasional / Gudang / Keuangan"
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Tipe Kontrak</label>
              <select
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(e.target.value as "PERMANENT" | "CONTRACT" | "PROBATION" | "PART_TIME")
                }
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              >
                <option value="PERMANENT">PERMANENT (Tetap)</option>
                <option value="CONTRACT">CONTRACT (PKWT)</option>
                <option value="PROBATION">PROBATION</option>
                <option value="PART_TIME">PART_TIME</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-ink">Kuota Cuti Tahunan (hari)</label>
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
              <label className="block font-medium text-ink">Email Kontak</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Telepon / WhatsApp</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            {editing ? (
              <div>
                <label className="block font-medium text-ink">Status Kepegawaian</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE" | "TERMINATED")}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="TERMINATED">TERMINATED</option>
                </select>
              </div>
            ) : null}
          </div>

          {canEditSalary ? (
            <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Kompensasi, Bank &amp; Vault Pajak Terenkripsi (Disembunyikan dari Branch Manager)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-ink">Gaji Pokok Bulanan (IDR)</label>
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
                  <label className="block font-medium text-ink">Status PTKP</label>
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
                  <label className="block font-medium text-ink">Kode Bank</label>
                  <input
                    type="text"
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    placeholder="BCA / BRI / MANDIRI"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">Nomor Rekening</label>
                  <input
                    type="text"
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">Nama Pemilik Rekening</label>
                  <input
                    type="text"
                    value={bankAccountHolder}
                    onChange={(e) => setBankAccountHolder(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">
                    NIK Baru {editing?.nik_masked ? `(${editing.nik_masked})` : "(Terenkripsi)"}
                  </label>
                  <input
                    type="text"
                    value={nik}
                    onChange={(e) => setNik(e.target.value)}
                    placeholder="Kosongkan jika tidak mengubah"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink">
                    NPWP Baru {editing?.npwp_masked ? `(${editing.npwp_masked})` : "(Terenkripsi)"}
                  </label>
                  <input
                    type="text"
                    value={npwp}
                    onChange={(e) => setNpwp(e.target.value)}
                    placeholder="Kosongkan jika tidak mengubah"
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
                  <span>Tandai sebagai Eksekutif (Auto-split ke Sub-Batch EXECUTIVE_OFFICER)</span>
                </label>
              ) : null}
            </div>
          ) : (
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-[11.5px] text-ink">
              Akses data gaji pokok, NIK/NPWP, dan rekening bank diblokir untuk peran Anda.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Karyawan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
