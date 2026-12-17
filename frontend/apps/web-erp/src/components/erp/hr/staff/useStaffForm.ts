"use client";

import type { HrEmployeeDto, UpsertEmployeePayload } from "@japra/api-contract";
import { useState } from "react";

export const PTKP_OPTIONS = [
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

export type EmploymentTypeValue = "PERMANENT" | "CONTRACT" | "PROBATION" | "PART_TIME";
export type EmployeeStatusValue = "ACTIVE" | "INACTIVE" | "TERMINATED";

export interface StaffFormState {
  employeeCode: string;
  fullName: string;
  contactEmail: string;
  phoneNumber: string;
  employmentType: EmploymentTypeValue;
  positionTitle: string;
  department: string;
  ptkpStatus: string;
  monthlyBaseSalary: string;
  fixedAllowanceAmount: string;
  bpjsKesNumber: string;
  bpjsTkNumber: string;
  joinedAt: string;
  resignedAt: string;
  bankCode: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  nik: string;
  npwp: string;
  annualLeaveQuota: string;
  isExecutive: boolean;
  status: EmployeeStatusValue;
}

export function createInitialStaffFormState(editing: HrEmployeeDto | null): StaffFormState {
  return {
    employeeCode: editing?.employee_code ?? "",
    fullName: editing?.full_name ?? "",
    contactEmail: editing?.contact_email ?? "",
    phoneNumber: editing?.phone_number ?? "",
    employmentType: (editing?.employment_type as EmploymentTypeValue) ?? "PERMANENT",
    positionTitle: editing?.position_title ?? "",
    department: editing?.department ?? "",
    ptkpStatus: editing?.ptkp_status ?? "TK/0",
    monthlyBaseSalary:
      editing?.monthly_base_salary !== null && editing?.monthly_base_salary !== undefined
        ? String(editing.monthly_base_salary)
        : "",
    fixedAllowanceAmount:
      editing?.fixed_allowance_amount !== null && editing?.fixed_allowance_amount !== undefined
        ? String(editing.fixed_allowance_amount)
        : "0",
    bpjsKesNumber: editing?.bpjs_kes_number ?? "",
    bpjsTkNumber: editing?.bpjs_tk_number ?? "",
    joinedAt: editing?.joined_at ?? "",
    resignedAt: editing?.resigned_at ?? "",
    bankCode: editing?.bank_code ?? "BCA",
    bankAccountNumber: editing?.bank_account_number ?? "",
    bankAccountHolder: editing?.bank_account_holder ?? "",
    nik: "",
    npwp: "",
    annualLeaveQuota: editing ? String(editing.annual_leave_quota) : "12",
    isExecutive: editing?.is_executive ?? false,
    status: (editing?.status as EmployeeStatusValue) ?? "ACTIVE",
  };
}

export function buildUpsertEmployeePayload(
  values: StaffFormState,
  options: {
    editing: HrEmployeeDto | null;
    branchId?: string;
    canEditSalary: boolean;
    isTa: boolean;
  },
): UpsertEmployeePayload {
  const payload: UpsertEmployeePayload = {
    ...(options.branchId ? { branch_id: options.branchId } : {}),
    ...(values.employeeCode.trim() ? { employee_code: values.employeeCode.trim() } : {}),
    full_name: values.fullName.trim(),
    contact_email: values.contactEmail.trim() || null,
    phone_number: values.phoneNumber.trim() || null,
    employment_type: values.employmentType,
    position_title: values.positionTitle.trim() || null,
    department: values.department.trim() || null,
    annual_leave_quota: Number(values.annualLeaveQuota || "12"),
    bpjs_kes_number: values.bpjsKesNumber.trim() || null,
    bpjs_tk_number: values.bpjsTkNumber.trim() || null,
    ...(values.joinedAt ? { joined_at: values.joinedAt } : {}),
    resigned_at: values.resignedAt || null,
    ...(options.editing ? { status: values.status } : {}),
  };

  if (options.canEditSalary) {
    payload.ptkp_status = values.ptkpStatus;
    if (values.monthlyBaseSalary.trim() !== "") {
      payload.monthly_base_salary = Number(values.monthlyBaseSalary);
    }
    if (values.fixedAllowanceAmount.trim() !== "") {
      payload.fixed_allowance_amount = Number(values.fixedAllowanceAmount);
    }
    payload.bank_code = values.bankCode.trim() || null;
    payload.bank_account_number = values.bankAccountNumber.trim() || null;
    payload.bank_account_holder = values.bankAccountHolder.trim() || null;
    if (values.nik.trim()) payload.nik = values.nik.trim();
    if (values.npwp.trim()) payload.npwp = values.npwp.trim();
    if (options.isTa) {
      payload.is_executive = values.isExecutive;
    }
  }

  return payload;
}

export function useStaffForm(editing: HrEmployeeDto | null) {
  const [values, setValues] = useState<StaffFormState>(() =>
    createInitialStaffFormState(editing),
  );

  function updateValues(patch: Partial<StaffFormState>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  return { values, updateValues };
}
