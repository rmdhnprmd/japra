"use client";

import { Clock, ShieldCheck } from "lucide-react";
import type { SupplierSheetFieldsProps, SupplierSheetSectionProps } from "@/components/erp/purchasing/suppliers/SupplierSheetFields";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpPaymentTermsField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { cn } from "@/lib/utils";

type SupplierSheetBankSectionProps = SupplierSheetSectionProps &
  Pick<
    SupplierSheetFieldsProps,
    "mode" | "existingHasBank" | "pendingBankStatus" | "pendingBankPayload" | "bankModified"
  >;

/** Commercial terms plus SoD-governed disbursement bank fields and governance notes. */
export function SupplierSheetBankSection({
  mode,
  values,
  disabled,
  onChange,
  idPrefix,
  existingHasBank,
  pendingBankStatus,
  pendingBankPayload,
  bankModified,
  sectionClassName,
}: SupplierSheetBankSectionProps) {
  const isEdit = mode === "edit";

  const hasPendingBank =
    isEdit &&
    pendingBankStatus === "PENDING_APPROVAL" &&
    Boolean(pendingBankPayload);

  return (
    <ErpSplitFormSection
      title="Commercial Terms & Disbursement Bank"
      description="Default AP settlement window and destination bank account for vendor disbursements."
      className={sectionClassName}
    >
      <div className="space-y-5">
        <ErpPaymentTermsField
          id={`${idPrefix}-terms`}
          value={values.termsDays}
          disabled={disabled}
          onChange={(next) => onChange({ termsDays: next })}
        />

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-3">
          <ErpFormField
            htmlFor={`${idPrefix}-bank-code`}
            label="Bank Code"
            labelAction={
              <span className="text-[11px] text-muted">Optional</span>
            }
          >
            <ErpInput
              id={`${idPrefix}-bank-code`}
              name="bank_code"
              type="text"
              disabled={disabled}
              maxLength={30}
              placeholder="e.g., BCA / MANDIRI"
              value={values.bankCode}
              onChange={(e) => onChange({ bankCode: e.target.value })}
              mono
              noMargin
              className={cn(ERP_SPLIT_INPUT_CLASS, "uppercase")}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`${idPrefix}-bank-account`}
            label="Account Number"
            labelAction={
              <span className="text-[11px] text-muted">Optional</span>
            }
          >
            <ErpInput
              id={`${idPrefix}-bank-account`}
              name="bank_account_number"
              type="text"
              disabled={disabled}
              maxLength={60}
              placeholder="Account number"
              value={values.bankAccount}
              onChange={(e) => onChange({ bankAccount: e.target.value })}
              mono
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`${idPrefix}-bank-holder`}
            label="Account Holder"
            labelAction={
              <span className="text-[11px] text-muted">Optional</span>
            }
          >
            <ErpInput
              id={`${idPrefix}-bank-holder`}
              name="bank_account_holder"
              type="text"
              disabled={disabled}
              maxLength={150}
              placeholder="Account holder name"
              value={values.bankHolder}
              onChange={(e) => onChange({ bankHolder: e.target.value })}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>

        {isEdit ? (
          hasPendingBank && pendingBankPayload ? (
            <ErpGovernanceNote
              icon={Clock}
              tone="warning"
              title="Bank Change Pending Approval"
              className="border-t border-line pt-4 sm:items-center"
              aside={
                <>
                  <p className="text-[11px] text-muted">
                    {pendingBankPayload.bank_code ?? "BANK"}
                  </p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                    {pendingBankPayload.bank_account_number ?? "—"}
                  </p>
                </>
              }
            >
              Queued update for{" "}
              <span className="font-medium text-ink">
                {pendingBankPayload.bank_account_holder ?? "holder unspecified"}
              </span>{" "}
              is awaiting sign-off in Approval Inbox.
            </ErpGovernanceNote>
          ) : (
            <ErpGovernanceNote
              icon={ShieldCheck}
              tone={existingHasBank && bankModified ? "warning" : "accent"}
              title="Disbursement Bank Governance"
              className="border-t border-line pt-4 sm:items-center"
              aside={
                existingHasBank && bankModified ? (
                  <span className="text-xs font-medium text-warning-ink">
                    Routes to Approval Inbox
                  </span>
                ) : undefined
              }
            >
              {existingHasBank
                ? "Modifying an existing bank account automatically routes a request to Approval Inbox (SoD anti-fraud)."
                : "Initial bank account setup saves directly. Future changes will require Approval Inbox sign-off."}
            </ErpGovernanceNote>
          )
        ) : null}
      </div>
    </ErpSplitFormSection>
  );
}
