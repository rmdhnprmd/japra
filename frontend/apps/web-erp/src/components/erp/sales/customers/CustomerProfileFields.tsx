"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CustomerProfileFieldsProps {
  mode: "create" | "edit";
  idPrefix: string;
  values: CustomerFormValues;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  gridClassName?: string;
}

export function CustomerProfileFields({
  mode,
  idPrefix,
  values,
  onChange,
  gridClassName = "mt-4 grid gap-4 sm:grid-cols-2",
}: CustomerProfileFieldsProps) {
  const isCreate = mode === "create";

  return (
    <div className={gridClassName}>
      <ErpFormField htmlFor={`${idPrefix}-code`} label="Customer Code" required={isCreate}>
        <ErpInput
          id={`${idPrefix}-code`}
          name="code"
          type="text"
          required={isCreate}
          disabled={!isCreate}
          maxLength={60}
          placeholder="e.g., CUST-001"
          value={values.code}
          onChange={(e) => onChange({ code: e.target.value })}
          mono
          className={isCreate ? "uppercase" : undefined}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-name`} label="Customer Company Name" required>
        <ErpInput
          id={`${idPrefix}-name`}
          name="name"
          type="text"
          required
          maxLength={200}
          placeholder="e.g., PT Nusantara Niaga"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-email`} label="Billing Email">
        <ErpInput
          id={`${idPrefix}-email`}
          name="contact_email"
          type="email"
          autoComplete="email"
          maxLength={255}
          placeholder="finance@customer.co.id"
          value={values.email}
          onChange={(e) => onChange({ email: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-phone`} label="Phone / WhatsApp">
        <ErpInput
          id={`${idPrefix}-phone`}
          name="phone_number"
          type="tel"
          autoComplete="tel"
          maxLength={40}
          placeholder="0812xxxxxxxx"
          value={values.phone}
          onChange={(e) => onChange({ phone: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-npwp`}
        label="Tax ID / NPWP (Optional)"
        className="sm:col-span-2"
      >
        <ErpInput
          id={`${idPrefix}-npwp`}
          name="tax_id_npwp"
          type="text"
          maxLength={40}
          placeholder="01.234.567.8-901.000"
          value={values.npwp}
          onChange={(e) => onChange({ npwp: e.target.value })}
          mono
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-address`}
        label="Billing / Delivery Address (Optional)"
        className="sm:col-span-2"
      >
        <ErpTextarea
          id={`${idPrefix}-address`}
          name="address"
          rows={2}
          maxLength={500}
          placeholder="Street address, district, city, postal code..."
          value={values.address}
          onChange={(e) => onChange({ address: e.target.value })}
        />
      </ErpFormField>
    </div>
  );
}
