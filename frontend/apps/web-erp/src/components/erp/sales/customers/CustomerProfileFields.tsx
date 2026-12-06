"use client";

import { CustomerAvatarUploader } from "@/components/erp/sales/customers/CustomerAvatarUploader";
import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { useCustomerLocationOptions } from "@/components/erp/sales/customers/useCustomerLocationOptions";
import {
  ErpCreatableSelect,
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CustomerProfileFieldsProps {
  mode: "create" | "edit";
  idPrefix: string;
  values: CustomerFormValues;
  disabled?: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  gridClassName?: string;
}

export function CustomerProfileFields({
  mode,
  idPrefix,
  values,
  disabled = false,
  onChange,
  gridClassName = "mt-4 grid gap-4 sm:grid-cols-2",
}: CustomerProfileFieldsProps) {
  const isCreate = mode === "create";
  const { options: locationOptions, addLocationOption } =
    useCustomerLocationOptions();

  return (
    <div className={gridClassName}>
      <CustomerAvatarUploader
        avatarDataUrl={values.avatarDataUrl}
        customerName={values.name}
        disabled={disabled}
        onChange={(next) => onChange({ avatarDataUrl: next })}
      />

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
          disabled={disabled}
          maxLength={200}
          placeholder="e.g., PT Nusantara Niaga"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-pic`} label="PIC Name" required>
        <ErpInput
          id={`${idPrefix}-pic`}
          name="pic_name"
          type="text"
          required
          disabled={disabled}
          maxLength={150}
          placeholder="e.g., Budi Santoso"
          value={values.picName}
          onChange={(e) => onChange({ picName: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-location`}
        label="Location Name"
        hint="Choose a site type or type a custom location name to add."
      >
        <ErpCreatableSelect
          id={`${idPrefix}-location`}
          name="location_name"
          value={values.locationName}
          options={locationOptions}
          onChange={(next) => onChange({ locationName: next })}
          onCreateOption={addLocationOption}
          placeholder="e.g., Head Office, Branch Office, Warehouse"
          emptyMessage="No saved locations yet. Type to add one."
          disabled={disabled}
          maxLength={100}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-email`} label="Billing Email" required>
        <ErpInput
          id={`${idPrefix}-email`}
          name="contact_email"
          type="email"
          required
          disabled={disabled}
          autoComplete="email"
          maxLength={255}
          placeholder="finance@customer.co.id"
          value={values.email}
          onChange={(e) => onChange({ email: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField htmlFor={`${idPrefix}-phone`} label="Phone / WhatsApp" required>
        <ErpInput
          id={`${idPrefix}-phone`}
          name="phone_number"
          type="tel"
          required
          disabled={disabled}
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
