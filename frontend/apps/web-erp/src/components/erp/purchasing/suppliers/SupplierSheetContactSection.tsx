"use client";

import type { SupplierSheetSectionProps } from "@/components/erp/purchasing/suppliers/SupplierSheetFields";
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

/** Contact channels, NPWP tax registration, and vendor address block. */
export function SupplierSheetContactSection({
  values,
  disabled,
  onChange,
  idPrefix,
  sectionClassName,
}: SupplierSheetSectionProps) {
  return (
    <ErpSplitFormSection
      title="Contact & Tax Registration"
      description="PO dispatch channels, NPWP tax registration, and vendor address for purchasing documents."
      className={sectionClassName}
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor={`${idPrefix}-email`}
          label="Contact Email"
          labelAction={
            <span className="text-[11px] text-muted">Optional</span>
          }
        >
          <ErpInput
            id={`${idPrefix}-email`}
            name="contact_email"
            type="email"
            disabled={disabled}
            autoComplete="email"
            maxLength={255}
            placeholder="procurement@vendor.co.id"
            value={values.email}
            onChange={(e) => onChange({ email: e.target.value })}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-phone`}
          label="Phone / WhatsApp"
          labelAction={
            <span className="text-[11px] text-muted">Optional</span>
          }
        >
          <ErpInput
            id={`${idPrefix}-phone`}
            name="phone_number"
            type="tel"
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
          label="Vendor Address"
          required
          className="sm:col-span-2"
        >
          <ErpTextarea
            id={`${idPrefix}-address`}
            name="address"
            rows={2}
            required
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
