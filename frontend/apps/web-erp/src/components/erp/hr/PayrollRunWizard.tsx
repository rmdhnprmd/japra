"use client";

import type { HrEmployeeDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

interface PayrollRunWizardProps {
  employees: HrEmployeeDto[];
  branchId?: string;
  isTa: boolean;
  isBmFallback: boolean;
  submitting: boolean;
  onGenerate: (payload: {
    branch_id?: string;
    period_year_month: string;
    include_owner?: boolean;
    default_pph21_mode: "NET" | "GROSS_UP";
    auto_calculate_bpjs: boolean;
    auto_deduct_shortage_claims: boolean;
    auto_cap_shortage: boolean;
    notes?: string;
  }) => Promise<void>;
}

export function PayrollRunWizard({
  employees,
  branchId,
  isTa,
  isBmFallback,
  submitting,
  onGenerate,
}: PayrollRunWizardProps) {
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [pph21Mode, setPph21Mode] = useState<"NET" | "GROSS_UP">("NET");
  const [autoBpjs, setAutoBpjs] = useState(true);
  const [autoShortage, setAutoShortage] = useState(true);
  const [includeOwner, setIncludeOwner] = useState(!isBmFallback);
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onGenerate({
      ...(branchId ? { branch_id: branchId } : {}),
      period_year_month: periodYm,
      include_owner: isBmFallback ? false : includeOwner,
      default_pph21_mode: pph21Mode,
      auto_calculate_bpjs: autoBpjs,
      auto_deduct_shortage_claims: autoShortage,
      auto_cap_shortage: true,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    setNotes("");
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
            Step 1 · Generate Multi-Sub-Batch Payroll Draft
          </p>
          <h2 className="font-display text-sm font-semibold text-ink">
            Jalankan Payroll Bulanan (Auto-Split Regular / Executive / Owner)
          </h2>
        </div>
        <span className="rounded-full bg-surface-2 px-3 py-1 font-mono text-[11px] text-muted">
          {employees.filter((e) => e.status === "ACTIVE").length} staf aktif di cakupan
        </span>
      </div>

      {isBmFallback ? (
        <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-ink">
          Mode Fallback Branch Manager aktif (0 HR &amp; 0 Akuntan di cabang). Draft hanya memproses staf reguler non-manajer; kompensasi Eksekutif &amp; Owner terisolasi.
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
        <div>
          <label className="block font-medium text-ink">Periode Payroll (YYYY-MM)</label>
          <input
            type="month"
            required
            value={periodYm}
            onChange={(e) => setPeriodYm(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
          />
        </div>
        <div>
          <label className="block font-medium text-ink">Mode PPh 21 Default</label>
          <select
            value={pph21Mode}
            onChange={(e) => setPph21Mode(e.target.value as "NET" | "GROSS_UP")}
            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
          >
            <option value="NET">NET (Dipotong dari Karyawan)</option>
            <option value="GROSS_UP">GROSS_UP (Ditanggung Perusahaan sebagai Tunjangan)</option>
          </select>
        </div>
        <div>
          <label className="block font-medium text-ink">Catatan Run</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Misal: Gaji Reguler & Lembur"
            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-ink">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={autoBpjs}
            onChange={(e) => setAutoBpjs(e.target.checked)}
          />
          <span>Hitung otomatis BPJS Kesehatan &amp; TK (Emp + Employer)</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={autoShortage}
            onChange={(e) => setAutoShortage(e.target.checked)}
          />
          <span>Potong otomatis Employee Shortage Claim (Cap PP 36/2021 ≤ 50% Bruto)</span>
        </label>
        {!isBmFallback ? (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeOwner}
              onChange={(e) => setIncludeOwner(e.target.checked)}
            />
            <span>Sertakan Sub-Batch Owner / Direktur (OWNER_PAYROLL)</span>
          </label>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-muted">
          {isTa
            ? "Tenant Admin melihat & mengelola sub-batch Regular, Executive Officer, serta Owner Payroll."
            : "Peran non-TA hanya melihat sub-batch Staf Reguler; Executive & Owner tetap dirahasiakan."}
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>{submitting ? "Menghitung..." : "Buat Draf Payroll Run"}</span>
        </button>
      </div>
    </form>
  );
}
