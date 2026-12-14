"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { useCustomerLocationOptions } from "@/components/erp/sales/customers/useCustomerLocationOptions";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAvatarUploadStrip,
  ErpCodeStatusBadge,
  ErpCreatableSelect,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";
import { cn } from "@/lib/utils";

interface CustomerSheetIdentitySectionProps {
  mode: "create" | "edit";
  values: CustomerFormValues;
  disabled: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  idPrefix: string;
  avatarFallbackName?: string;
  codeCheck?: UniqueCodeCheckState;
  sectionClassName?: string;
}

export function CustomerSheetIdentitySection({
  mode,
  values,
  disabled,
  onChange,
  idPrefix,
  avatarFallbackName,
  codeCheck,
  sectionClassName,
}: CustomerSheetIdentitySectionProps) {
  const { options: locationOptions, addLocationOption } =
    useCustomerLocationOptions();

  const isEdit = mode === "edit";

  const codeError =
    !isEdit && codeCheck?.isTaken
      ? `Customer code ${codeCheck.checkedCode} is already registered to another customer.`
      : undefined;

  return (
    <ErpSplitFormSection
      title="Customer Identity"
      description="Core B2B master profile, primary contact person, and operating site."
      className={sectionClassName}
    >
      <div className="space-y-5">
        <ErpAvatarUploadStrip
          avatarDataUrl={values.avatarDataUrl}
          fallbackName={
            values.name.trim() ||
            avatarFallbackName ||
            (isEdit ? "Customer" : "New Customer")
          }
          disabled={disabled}
          onChange={(next) => onChange({ avatarDataUrl: next })}
        />

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor={`${idPrefix}-code`}
            label="Customer Code"
            required={!isEdit}
            labelAction={<ErpCodeStatusBadge mode={mode} codeCheck={codeCheck} />}
            error={codeError}
          >
            <ErpInput
              id={`${idPrefix}-code`}
              name="code"
              type="text"
              required={!isEdit}
              disabled={isEdit || disabled}
              maxLength={60}
              placeholder={isEdit ? undefined : "e.g., CUST-001"}
              value={values.code}
              onChange={
                isEdit ? undefined : (e) => onChange({ code: e.target.value })
              }
              aria-invalid={(!isEdit && codeCheck?.isTaken) || undefined}
              mono
              noMargin
              className={cn(
                ERP_SPLIT_INPUT_CLASS,
                "uppercase",
                isEdit && "bg-bg/60 text-muted border-line shadow-none",
                !isEdit &&
                  codeCheck?.isTaken &&
                  "border-danger focus:border-danger",
              )}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`${idPrefix}-name`}
            label="Customer Company Name"
            required
          >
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
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`${idPrefix}-pic`}
            label="PIC Name"
            required
          >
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
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`${idPrefix}-location`}
            label="Location"
            hint="Choose a site type or type a custom location name."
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
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
