"use client";

import type { CustomerDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { useState } from "react";
import {
  buildUpdateCustomerProfilePayload,
  customerToFormValues,
  hasRequiredCustomerProfileFields,
  INITIAL_CUSTOMER_FORM_VALUES,
  parsePaymentTermsDays,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import { CustomerSheetFields } from "@/components/erp/sales/customers/CustomerSheetFields";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";

export type UpdateCustomerProfilePayload = ReturnType<
  typeof buildUpdateCustomerProfilePayload
>;

interface CustomerEditModalProps {
  customer: CustomerDto | null;
  open?: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSave: (
    customerId: string,
    payload: UpdateCustomerProfilePayload,
  ) => Promise<boolean>;
}

function hasCustomerProfileChanges(
  current: CustomerFormValues,
  initial: CustomerFormValues,
): boolean {
  return (
    current.name.trim() !== initial.name.trim() ||
    current.customerGroupId !== initial.customerGroupId ||
    current.picName.trim() !== initial.picName.trim() ||
    current.locationName.trim() !== initial.locationName.trim() ||
    current.avatarDataUrl !== initial.avatarDataUrl ||
    current.email.trim() !== initial.email.trim() ||
    current.phone.trim() !== initial.phone.trim() ||
    current.npwp.trim() !== initial.npwp.trim() ||
    current.address.trim() !== initial.address.trim() ||
    parsePaymentTermsDays(current.termsDays) !==
      parsePaymentTermsDays(initial.termsDays)
  );
}

export function CustomerEditModal({
  customer,
  open,
  submitting,
  onClose,
  onExited,
  onSave,
}: CustomerEditModalProps) {
  const isOpen = open ?? Boolean(customer);
  const [values, setValues] = useState<CustomerFormValues>(
    INITIAL_CUSTOMER_FORM_VALUES,
  );
  const [prevCustomer, setPrevCustomer] = useState<CustomerDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (customer !== prevCustomer || isOpen !== prevOpen) {
    setPrevCustomer(customer);
    setPrevOpen(isOpen);
    if (isOpen && customer) {
      setValues(customerToFormValues(customer));
    }
  }

  function handlePatch(patch: Partial<CustomerFormValues>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  const initialValues = customer
    ? customerToFormValues(customer)
    : INITIAL_CUSTOMER_FORM_VALUES;
  const canSubmit = hasRequiredCustomerProfileFields(values);
  const isDirty = customer
    ? hasCustomerProfileChanges(values, initialValues)
    : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer || !canSubmit || !isDirty) return;
    const ok = await onSave(
      customer.id,
      buildUpdateCustomerProfilePayload(values),
    );
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Edit Customer Profile"
      titleId="edit-customer-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={values.code || customer?.code}
          title="Customer code is permanent once registered"
        />
      }
      subtitle="Update master contact details, PIC, operating location, tax ID, and payment terms."
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit || !isDirty}
      submitLabel={submitting ? "Saving Changes..." : "Save Changes"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus canSubmit={canSubmit} isDirty={isDirty} />
      }
    >
      <CustomerSheetFields
        mode="edit"
        values={values}
        disabled={submitting}
        onChange={handlePatch}
        avatarFallbackName={customer?.name}
        currentCreditLimit={customer ? (customer.credit_limit ?? 0) : undefined}
        canvasClassName="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6"
        sectionClassName="py-6"
      />
    </ErpSheetModal>
  );
}
