"use client";

import type { HrEmployeeDto, UpsertEmployeePayload } from "@japra/api-contract";
import type { FormEvent } from "react";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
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
  const { values, updateValues } = useStaffForm(editing);

  async function handleSubmit(e: FormEvent) {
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
    <ErpModalFrame
      title={editing ? `Edit Staff · ${editing.full_name}` : "Add Employee Profile"}
      align="center"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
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

        <ErpModalFooter
          bordered={false}
          onCancel={onClose}
          submitting={submitting}
          submitLabel={submitting ? "Saving..." : editing ? "Save Changes" : "Add Employee"}
        />
      </form>
    </ErpModalFrame>
  );
}
