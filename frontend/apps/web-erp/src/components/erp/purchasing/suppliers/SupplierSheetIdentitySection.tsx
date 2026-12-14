"use client";

import type { SupplierSheetFieldsProps, SupplierSheetSectionProps } from "@/components/erp/purchasing/suppliers/SupplierSheetFields";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAvatarUploadStrip,
  ErpCodeStatusBadge,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";

type SupplierSheetIdentitySectionProps = SupplierSheetSectionProps &
  Pick<SupplierSheetFieldsProps, "mode" | "avatarFallbackName" | "codeCheck">;

/** Vendor identity block: avatar, supplier code (uniqueness check), legal name, and PIC. */
export function SupplierSheetIdentitySection({
  mode,
  values,
  disabled,
  onChange,
  idPrefix,
  avatarFallbackName,
  codeCheck,
  sectionClassName,
}: SupplierSheetIdentitySectionProps) {
  const isEdit = mode === "edit";

  const codeError =
    !isEdit && codeCheck?.isTaken
      ? `Supplier code ${codeCheck.checkedCode} is already registered to another supplier.`
      : undefined;

  return (
    <ErpSplitFormSection
      title="Vendor Identity"
      description="Core supplier master profile used across purchase orders, goods receipts, and AP bills."
      className={sectionClassName}
    >
      <div className="space-y-5">
        <ErpAvatarUploadStrip
          avatarDataUrl={values.avatarDataUrl}
          fallbackName={
            values.name.trim() ||
            avatarFallbackName ||
            (isEdit ? "Supplier" : "New Supplier")
          }
          title="Vendor Logo or PIC Photo"
          disabled={disabled}
          onChange={(next) => onChange({ avatarDataUrl: next })}
        />

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor={`${idPrefix}-code`}
            label="Supplier Code"
            required={!isEdit}
            labelAction={
              <ErpCodeStatusBadge mode={mode} codeCheck={codeCheck} />
            }
            error={codeError}
          >
            <ErpInput
              id={`${idPrefix}-code`}
              name="code"
              type="text"
              required={!isEdit}
              disabled={isEdit || disabled}
              maxLength={60}
              placeholder={isEdit ? undefined : "e.g., SUP-001"}
              value={values.code}
              onChange={
                isEdit
                  ? undefined
                  : (e) => onChange({ code: e.target.value })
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
            label="Legal / Trading Name"
            required
          >
            <ErpInput
              id={`${idPrefix}-name`}
              name="name"
              type="text"
              required
              disabled={disabled}
              maxLength={200}
              placeholder="e.g., PT Sumber Makmur Jaya"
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
            className="sm:col-span-2"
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
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
