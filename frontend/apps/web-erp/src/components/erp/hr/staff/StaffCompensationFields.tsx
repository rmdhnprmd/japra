"use client";

import type { HrEmployeeDto } from "@japra/api-contract";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { PTKP_OPTIONS, type StaffFormState } from "./useStaffForm";

interface StaffCompensationFieldsProps {
  values: StaffFormState;
  editing: HrEmployeeDto | null;
  canEditSalary: boolean;
  isTa: boolean;
  onChange: (patch: Partial<StaffFormState>) => void;
}

export function StaffCompensationFields({
  values,
  editing,
  canEditSalary,
  isTa,
  onChange,
}: StaffCompensationFieldsProps) {
  if (!canEditSalary) {
    return (
      <ErpCallout tone="caution" size="sm" className="rounded-lg">
        Base salary, NIK/NPWP, and bank account data are restricted for your role.
      </ErpCallout>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted">
        Compensation, Bank, &amp; Encrypted Tax Vault (Hidden from Branch Managers)
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="staff-base-salary" label="Monthly Base Salary (IDR)">
          <ErpInput
            id="staff-base-salary"
            type="number"
            min={0}
            step="1"
            mono
            value={values.monthlyBaseSalary}
            onChange={(e) => onChange({ monthlyBaseSalary: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-fixed-allowance" label="Fixed Allowance / Tunjangan Tetap (IDR)">
          <ErpInput
            id="staff-fixed-allowance"
            type="number"
            min={0}
            step="1"
            mono
            value={values.fixedAllowanceAmount}
            onChange={(e) => onChange({ fixedAllowanceAmount: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-ptkp" label="PTKP Status">
          <ErpSelect
            id="staff-ptkp"
            value={values.ptkpStatus}
            onChange={(e) => onChange({ ptkpStatus: e.target.value })}
          >
            {PTKP_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="staff-bank-code" label="Bank Code">
          <ErpInput
            id="staff-bank-code"
            type="text"
            value={values.bankCode}
            onChange={(e) => onChange({ bankCode: e.target.value })}
            placeholder="BCA / BRI / MANDIRI"
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-bank-account" label="Bank Account Number">
          <ErpInput
            id="staff-bank-account"
            type="text"
            mono
            value={values.bankAccountNumber}
            onChange={(e) => onChange({ bankAccountNumber: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-bank-holder" label="Account Holder Name">
          <ErpInput
            id="staff-bank-holder"
            type="text"
            value={values.bankAccountHolder}
            onChange={(e) => onChange({ bankAccountHolder: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="staff-nik"
          label={`New NIK ${editing?.nik_masked ? `(${editing.nik_masked})` : "(Encrypted)"}`}
        >
          <ErpInput
            id="staff-nik"
            type="text"
            mono
            value={values.nik}
            onChange={(e) => onChange({ nik: e.target.value })}
            placeholder="Leave blank to keep unchanged"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="staff-npwp"
          label={`New NPWP ${editing?.npwp_masked ? `(${editing.npwp_masked})` : "(Encrypted)"}`}
        >
          <ErpInput
            id="staff-npwp"
            type="text"
            mono
            value={values.npwp}
            onChange={(e) => onChange({ npwp: e.target.value })}
            placeholder="Leave blank to keep unchanged"
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-bpjs-kes" label="BPJS Kesehatan Card No.">
          <ErpInput
            id="staff-bpjs-kes"
            type="text"
            mono
            value={values.bpjsKesNumber}
            onChange={(e) => onChange({ bpjsKesNumber: e.target.value })}
            placeholder="Optional 13-digit card no."
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-bpjs-tk" label="BPJS TK KPJ No.">
          <ErpInput
            id="staff-bpjs-tk"
            type="text"
            mono
            value={values.bpjsTkNumber}
            onChange={(e) => onChange({ bpjsTkNumber: e.target.value })}
            placeholder="Optional 11-digit KPJ no."
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-joined-at" label="Join Date (THR & PPh 21 Basis)">
          <ErpInput
            id="staff-joined-at"
            type="date"
            mono
            value={values.joinedAt}
            onChange={(e) => onChange({ joinedAt: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor="staff-resigned-at" label="Resign Date (Optional)">
          <ErpInput
            id="staff-resigned-at"
            type="date"
            mono
            value={values.resignedAt}
            onChange={(e) => onChange({ resignedAt: e.target.value })}
          />
        </ErpFormField>
      </div>
      {isTa ? (
        <ErpCheckboxField
          checked={values.isExecutive}
          onChange={(e) => onChange({ isExecutive: e.target.checked })}
          label="Mark as Executive (auto-split into EXECUTIVE_OFFICER sub-batch)"
          labelClassName="pt-1 font-medium"
        />
      ) : null}
    </div>
  );
}
