"use client";

import type { HrEmployeeDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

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
  }) => Promise<boolean>;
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
    const ok = await onGenerate({
      ...(branchId ? { branch_id: branchId } : {}),
      period_year_month: periodYm,
      include_owner: isBmFallback ? false : includeOwner,
      default_pph21_mode: pph21Mode,
      auto_calculate_bpjs: autoBpjs,
      auto_deduct_shortage_claims: autoShortage,
      auto_cap_shortage: true,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    if (ok) {
      setNotes("");
    }
  }

  const activeStaffCount = employees.filter((e) => e.status === "ACTIVE").length;

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        title="Run Monthly Payroll (Auto-Split Regular, Executive, & Owner)"
        description="Step 1 · Generate Multi-Sub-Batch Payroll Draft"
        headerBorder={false}
        actions={
          <ErpStatusBadge tone="surface" className="text-[11px] font-normal">
            {activeStaffCount} active staff in scope
          </ErpStatusBadge>
        }
      >
        {isBmFallback ? (
          <ErpCallout tone="caution" className="mt-3 p-3">
            Branch Manager fallback mode is active (no HR or Accountant in this branch). This draft covers regular non-manager staff only; Executive and Owner compensation stays isolated.
          </ErpCallout>
        ) : null}

      <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
        <ErpFormField htmlFor="payroll-period" label="Payroll Period (YYYY-MM)">
          <ErpInput
            id="payroll-period"
            type="month"
            required
            mono
            value={periodYm}
            onChange={(e) => setPeriodYm(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="payroll-pph21-mode" label="Default PPh 21 Mode">
          <ErpSelect
            id="payroll-pph21-mode"
            value={pph21Mode}
            onChange={(e) => setPph21Mode(e.target.value as "NET" | "GROSS_UP")}
          >
            <option value="NET">NET (Deducted from Employee)</option>
            <option value="GROSS_UP">GROSS_UP (Employer-Borne Tax Allowance)</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="payroll-run-notes" label="Run Notes">
          <ErpInput
            id="payroll-run-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Regular salary and overtime"
          />
        </ErpFormField>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-5">
        <ErpCheckboxField
          checked={autoBpjs}
          onChange={(e) => setAutoBpjs(e.target.checked)}
          label="Auto-calculate BPJS Kesehatan & Ketenagakerjaan (Employee + Employer)"
        />
        <ErpCheckboxField
          checked={autoShortage}
          onChange={(e) => setAutoShortage(e.target.checked)}
          label="Auto-deduct employee shortage claims (PP 36/2021 cap ≤ 50% gross)"
        />
        {!isBmFallback ? (
          <ErpCheckboxField
            checked={includeOwner}
            onChange={(e) => setIncludeOwner(e.target.checked)}
            label="Include Owner / Director sub-batch (OWNER_PAYROLL)"
          />
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-muted">
          {isTa
            ? "Tenant Admins view and manage Regular, Executive Officer, and Owner Payroll sub-batches."
            : "Non-admin roles view the Regular Staff sub-batch only; Executive and Owner sub-batches remain private."}
        </p>
        <ErpButton type="submit" disabled={submitting}>
          <Plus className="size-3.5" aria-hidden />
          <span>{submitting ? "Calculating..." : "Create Payroll Draft"}</span>
        </ErpButton>
      </div>
      </ErpFormSectionCard>
    </form>
  );
}
