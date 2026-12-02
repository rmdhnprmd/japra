"use client";

import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";

export interface SupplierFormValues {
  code: string;
  name: string;
  email: string;
  phone: string;
  npwp: string;
  terms: string;
  bankCode: string;
  bankAccount: string;
  bankHolder: string;
}

interface SupplierProfileFieldsProps {
  mode: "create" | "edit";
  idPrefix: string;
  values: SupplierFormValues;
  onChange: (patch: Partial<SupplierFormValues>) => void;
  gridClassName?: string;
}

export function SupplierProfileFields({
  mode,
  idPrefix,
  values,
  onChange,
  gridClassName = "grid gap-3 sm:grid-cols-2",
}: SupplierProfileFieldsProps) {
  const isCreate = mode === "create";

  return (
    <div className={gridClassName}>
      <ErpFormField htmlFor={`${idPrefix}-code`} label="Supplier Code" required={isCreate}>
        <ErpInput
          id={`${idPrefix}-code`}
          name="code"
          type="text"
          required={isCreate}
          disabled={!isCreate}
          maxLength={60}
          placeholder="e.g., SUP-001"
          value={values.code}
          onChange={(e) => onChange({ code: e.target.value })}
          mono
          className={isCreate ? "uppercase" : undefined}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-name`} label="Legal / Trading Name" required>
        <ErpInput
          id={`${idPrefix}-name`}
          name="name"
          type="text"
          required
          maxLength={200}
          placeholder="e.g., PT Sumber Makmur Jaya"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-email`} label="Contact Email">
        <ErpInput
          id={`${idPrefix}-email`}
          name="contact_email"
          type="email"
          autoComplete="email"
          maxLength={255}
          placeholder={isCreate ? "procurement@vendor.co.id" : "vendor@example.com"}
          value={values.email}
          onChange={(e) => onChange({ email: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-phone`}
        label={isCreate ? "Phone / WhatsApp" : "Phone Number"}
      >
        <ErpInput
          id={`${idPrefix}-phone`}
          name="phone_number"
          type="tel"
          autoComplete="tel"
          maxLength={40}
          placeholder={isCreate ? "0812xxxxxxxx" : "0812..."}
          value={values.phone}
          onChange={(e) => onChange({ phone: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-npwp`} label="NPWP (Optional)">
        <ErpInput
          id={`${idPrefix}-npwp`}
          name="tax_id_npwp"
          type="text"
          maxLength={40}
          placeholder={isCreate ? "01.234.567.8-901.000" : "00.000.000.0-000.000"}
          value={values.npwp}
          onChange={(e) => onChange({ npwp: e.target.value })}
          mono={isCreate}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-terms`}
        label="Payment Terms (Days)"
        required={!isCreate}
      >
        <ErpInput
          id={`${idPrefix}-terms`}
          name="payment_terms_days"
          type="number"
          min="0"
          max="365"
          required={!isCreate}
          value={values.terms}
          onChange={(e) => onChange({ terms: e.target.value })}
          mono={isCreate}
        />
      </ErpFormField>
    </div>
  );
}
