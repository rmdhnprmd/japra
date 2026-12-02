"use client";

import { ErpFormField, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  EmployeeStatusValue,
  EmploymentTypeValue,
  StaffFormState,
} from "./useStaffForm";

interface StaffBasicInfoFieldsProps {
  values: StaffFormState;
  isEditing: boolean;
  onChange: (patch: Partial<StaffFormState>) => void;
}

export function StaffBasicInfoFields({
  values,
  isEditing,
  onChange,
}: StaffBasicInfoFieldsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ErpFormField
        htmlFor="staff-employee-code"
        label="Employee Code (auto-generated if blank)"
      >
        <ErpInput
          id="staff-employee-code"
          type="text"
          value={values.employeeCode}
          onChange={(e) => onChange({ employeeCode: e.target.value })}
          disabled={isEditing}
          placeholder="EMP-0001"
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-full-name" label="Full Name" required>
        <ErpInput
          id="staff-full-name"
          type="text"
          required
          value={values.fullName}
          onChange={(e) => onChange({ fullName: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-job-title" label="Job Title">
        <ErpInput
          id="staff-job-title"
          type="text"
          value={values.positionTitle}
          onChange={(e) => onChange({ positionTitle: e.target.value })}
          placeholder="Cashier, Supervisor, or Accountant"
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-department" label="Department">
        <ErpInput
          id="staff-department"
          type="text"
          value={values.department}
          onChange={(e) => onChange({ department: e.target.value })}
          placeholder="Operations, Warehouse, or Finance"
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-employment-type" label="Employment Type">
        <ErpSelect
          id="staff-employment-type"
          value={values.employmentType}
          onChange={(e) =>
            onChange({ employmentType: e.target.value as EmploymentTypeValue })
          }
        >
          <option value="PERMANENT">Permanent</option>
          <option value="CONTRACT">Contract</option>
          <option value="PROBATION">Probation</option>
          <option value="PART_TIME">Part-Time</option>
        </ErpSelect>
      </ErpFormField>

      <ErpFormField htmlFor="staff-leave-quota" label="Annual Leave Quota (Days)">
        <ErpInput
          id="staff-leave-quota"
          type="number"
          min={0}
          max={60}
          value={values.annualLeaveQuota}
          onChange={(e) => onChange({ annualLeaveQuota: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-contact-email" label="Contact Email">
        <ErpInput
          id="staff-contact-email"
          type="email"
          value={values.contactEmail}
          onChange={(e) => onChange({ contactEmail: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor="staff-phone" label="Phone / WhatsApp">
        <ErpInput
          id="staff-phone"
          type="text"
          value={values.phoneNumber}
          onChange={(e) => onChange({ phoneNumber: e.target.value })}
        />
      </ErpFormField>

      {isEditing ? (
        <ErpFormField htmlFor="staff-status" label="Employment Status">
          <ErpSelect
            id="staff-status"
            value={values.status}
            onChange={(e) =>
              onChange({ status: e.target.value as EmployeeStatusValue })
            }
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="TERMINATED">Terminated</option>
          </ErpSelect>
        </ErpFormField>
      ) : null}
    </div>
  );
}
