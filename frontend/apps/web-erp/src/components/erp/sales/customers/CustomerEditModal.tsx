"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useState } from "react";
import { CustomerProfileFields } from "@/components/erp/sales/customers/CustomerProfileFields";
import {
  buildUpdateCustomerProfilePayload,
  customerToFormValues,
  INITIAL_CUSTOMER_FORM_VALUES,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";

export type UpdateCustomerProfilePayload = ReturnType<
  typeof buildUpdateCustomerProfilePayload
>;

interface CustomerEditModalProps {
  customer: CustomerDto | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (
    customerId: string,
    payload: UpdateCustomerProfilePayload,
  ) => Promise<boolean>;
}

export function CustomerEditModal({
  customer,
  submitting,
  onClose,
  onSave,
}: CustomerEditModalProps) {
  const [values, setValues] = useState<CustomerFormValues>(
    INITIAL_CUSTOMER_FORM_VALUES,
  );
  const [prevCustomer, setPrevCustomer] = useState<CustomerDto | null>(null);

  if (customer !== prevCustomer) {
    setPrevCustomer(customer);
    if (customer) {
      setValues(customerToFormValues(customer));
    }
  }

  function handlePatch(patch: Partial<CustomerFormValues>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer || !values.name.trim()) return;
    const ok = await onSave(
      customer.id,
      buildUpdateCustomerProfilePayload(values),
    );
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpModal
      open={Boolean(customer)}
      onClose={onClose}
      ariaLabelledBy="edit-customer-modal-title"
      panelClassName="w-full max-w-2xl"
    >
      <ErpModalFrame
        title="Edit Customer Profile"
        titleId="edit-customer-modal-title"
        subtitle="Update master contact details, NPWP, address, and payment terms."
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <CustomerProfileFields
            mode="edit"
            idPrefix="edit-customer"
            values={values}
            onChange={handlePatch}
          />

          <ErpFormField
            htmlFor="edit-customer-terms"
            label="Payment Terms (Days)"
            hint="0 days for COD/Cash, up to 365 days."
          >
            <ErpInput
              id="edit-customer-terms"
              name="payment_terms_days"
              type="number"
              min="0"
              max="365"
              value={values.termsDays}
              onChange={(e) => handlePatch({ termsDays: e.target.value })}
              mono
            />
          </ErpFormField>

          <ErpModalFooter
            onCancel={onClose}
            submitting={submitting}
            submitDisabled={!values.name.trim()}
            submitLabel={submitting ? "Saving..." : "Save Changes"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
