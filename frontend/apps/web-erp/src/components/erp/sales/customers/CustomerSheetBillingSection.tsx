"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CustomerSheetBillingSectionProps {
  values: CustomerFormValues;
  disabled: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  idPrefix: string;
  sectionClassName?: string;
}

export function CustomerSheetBillingSection({
  values,
  disabled,
  onChange,
  idPrefix,
  sectionClassName,
}: CustomerSheetBillingSectionProps) {
  return (
    <ErpSplitFormSection
      title="Billing Contact & Tax"
      description="Invoice delivery channels, NPWP tax registration, and shipping address."
      className={sectionClassName}
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor={`${idPrefix}-email`}
          label="Billing Email"
          required
        >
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
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-phone`}
          label="Phone / WhatsApp"
          required
        >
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
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-npwp`}
          label="Tax ID / NPWP"
          labelAction={
            <span className="text-[11px] text-muted">Optional</span>
          }
          className="sm:col-span-2"
        >
          <ErpInput
            id={`${idPrefix}-npwp`}
            name="tax_id_npwp"
            type="text"
            disabled={disabled}
            maxLength={40}
            placeholder="01.234.567.8-901.000"
            value={values.npwp}
            onChange={(e) => onChange({ npwp: e.target.value })}
            mono
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-address`}
          label="Billing & Delivery Address"
          labelAction={
            <span className="text-[11px] text-muted">Optional</span>
          }
          className="sm:col-span-2"
        >
          <ErpTextarea
            id={`${idPrefix}-address`}
            name="address"
            rows={2}
            disabled={disabled}
            maxLength={500}
            placeholder="Street address, district, city, postal code..."
            value={values.address}
            onChange={(e) => onChange({ address: e.target.value })}
            noMargin
            className={ERP_SPLIT_TEXTAREA_CLASS}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
