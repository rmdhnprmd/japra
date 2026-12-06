"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { useCustomerLocationOptions } from "@/components/erp/sales/customers/useCustomerLocationOptions";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpAvatarUploadStrip,
  ErpCreatableSelect,
  ErpFormField,
  ErpInput,
  ErpPaymentTermsField,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface CustomerSheetFieldsProps {
  mode: "create" | "edit";
  values: CustomerFormValues;
  disabled?: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  /** Prefix for input IDs to avoid collisions when mounted alongside another form. */
  idPrefix?: string;
  avatarFallbackName?: string;
  /** Real-time code uniqueness state (used in `create` mode). */
  codeCheck?: UniqueCodeCheckState;
  /** Current credit limit shown in the read-only governance strip (`edit` mode). */
  currentCreditLimit?: number | null;
  canvasClassName?: string;
  sectionClassName?: string;
}

/**
 * Shared Quiet Luxury form sections for both Create Customer (`/sales/customers/create`)
 * and Edit Customer (`CustomerEditModal`). Keeps identity, billing/tax, and commercial
 * terms fields in sync across both flows.
 */
export function CustomerSheetFields({
  mode,
  values,
  disabled = false,
  onChange,
  idPrefix = mode === "edit" ? "edit-customer" : "customer",
  avatarFallbackName,
  codeCheck,
  currentCreditLimit,
  canvasClassName,
  sectionClassName,
}: CustomerSheetFieldsProps) {
  const { options: locationOptions, addLocationOption } =
    useCustomerLocationOptions();

  const isEdit = mode === "edit";

  const codeStatusAction = (() => {
    if (isEdit) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-muted">
          <Lock className="size-3" aria-hidden />
          Permanent
        </span>
      );
    }
    if (
      !codeCheck ||
      codeCheck.status === "idle" ||
      codeCheck.status === "error"
    ) {
      return null;
    }
    if (codeCheck.isChecking) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-muted">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          Checking…
        </span>
      );
    }
    if (codeCheck.isTaken) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-danger">
          <AlertCircle className="size-3" aria-hidden />
          Already in use
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="size-3" aria-hidden />
        Available
      </span>
    );
  })();

  const codeError =
    !isEdit && codeCheck?.isTaken
      ? `Customer code ${codeCheck.checkedCode} is already registered to another customer.`
      : undefined;

  return (
    <ErpSplitFormCanvas className={canvasClassName}>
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
              labelAction={codeStatusAction}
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

      <ErpSplitFormSection
        title={isEdit ? "Commercial Terms" : "Commercial Terms & Credit Exposure"}
        description={
          isEdit
            ? "Default invoice settlement window for new sales orders and invoices."
            : "Default invoice settlement window and initial B2B AR credit ceiling."
        }
        className={sectionClassName}
      >
        {isEdit ? (
          <div className="space-y-5">
            <ErpPaymentTermsField
              id={`${idPrefix}-terms`}
              value={values.termsDays}
              disabled={disabled}
              onChange={(next) => onChange({ termsDays: next })}
            />

            {currentCreditLimit !== undefined ? (
              <ErpGovernanceNote
                icon={ShieldCheck}
                tone="accent"
                title="Credit Limit Governance"
                className="border-t border-line pt-4 sm:items-center"
                aside={
                  <>
                    <p className="text-[11px] text-muted">Current Limit</p>
                    <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                      {formatIdr(currentCreditLimit ?? 0)}
                    </p>
                  </>
                }
              >
                Adjustments to the credit ceiling route through Propose Limit
                and the Approval Inbox.
              </ErpGovernanceNote>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
            <ErpPaymentTermsField
              id={`${idPrefix}-terms`}
              value={values.termsDays}
              disabled={disabled}
              onChange={(next) => onChange({ termsDays: next })}
            />

            <ErpFormField
              htmlFor={`${idPrefix}-credit-limit`}
              label="Initial Credit Limit"
              hint="Maximum open AR balance allowed before credit-hold review."
            >
              <ErpAffixedInput
                id={`${idPrefix}-credit-limit`}
                name="credit_limit"
                type="number"
                min="0"
                step="100000"
                disabled={disabled}
                value={values.creditLimit}
                onChange={(e) => onChange({ creditLimit: e.target.value })}
                prefix="Rp"
                containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
                inputClassName="text-[13px]"
              />
            </ErpFormField>
          </div>
        )}
      </ErpSplitFormSection>
    </ErpSplitFormCanvas>
  );
}
