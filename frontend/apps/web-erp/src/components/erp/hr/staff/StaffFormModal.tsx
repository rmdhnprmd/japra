"use client";

import type { HrEmployeeDto, UpsertEmployeePayload } from "@japra/api-contract";
import type { FormEvent } from "react";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { StaffBasicInfoFields } from "./StaffBasicInfoFields";
import { StaffCompensationFields } from "./StaffCompensationFields";
import { buildUpsertEmployeePayload, useStaffForm } from "./useStaffForm";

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
    <StaffFormModalContent
      key={editing?.id ?? "new"}
      open={open}
      editing={editing}
      branchId={branchId}
      canEditSalary={canEditSalary}
      isTa={isTa}
      submitting={submitting}
      onClose={onClose}
      onExited={onExited}
      onSubmit={onSubmit}
    />
  );
}

function StaffFormModalContent({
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
  const { values, updateValues } = useStaffForm(editing);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = buildUpsertEmployeePayload(values, {
      editing,
      branchId,
      canEditSalary,
      isTa,
    });
    await onSubmit(payload, editing?.id);
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="staff-form-modal-title"
      title={editing ? `Edit Staff · ${editing.full_name}` : "Add Employee Profile"}
      panelClassName="w-full max-w-2xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={submitting ? "Saving..." : editing ? "Save Changes" : "Add Employee"}
    >
      <div className="space-y-4 text-xs">
        <StaffBasicInfoFields
          values={values}
          isEditing={Boolean(editing)}
          onChange={updateValues}
        />

        <StaffCompensationFields
          values={values}
          editing={editing}
          canEditSalary={canEditSalary}
          isTa={isTa}
          onChange={updateValues}
        />
      </div>
    </ErpSheetModal>
  );
}
