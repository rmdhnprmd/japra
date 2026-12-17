"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { ReactNode } from "react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextActionButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpSegmentedControl";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

export interface ErpSettlementTransferSectionProps<TMode extends string> {
  idPrefix: string;
  sectionTitle: string;
  sectionDescription: string;
  modeAriaLabel: string;
  modeOptions: ReadonlyArray<ErpSegmentedOption<TMode>>;
  mode: TMode;
  onModeChange: (mode: TMode) => void;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  dateLabel: string;
  paymentDate: string;
  onPaymentDateChange: (value: string) => void;
  partyField: ReactNode;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  onCashBankAccountChange: (accountId: string) => void;
  amountLabel: string;
  amountInputName: string;
  amountValue: string;
  onAmountChange: (value: string) => void;
  showMatchAllocated: boolean;
  allocatedTotal: number;
  onMatchAllocated: () => void;
  referenceLabel: string;
  referencePlaceholder: string;
  transferReference: string;
  onTransferReferenceChange: (value: string) => void;
  paymentProofFile: File | null;
  onPaymentProofChange: (file: File | null) => void;
  disabled?: boolean;
}

/**
 * Shared split-form section for AP disbursement and AR receipt mode, party, bank account,
 * amount, transfer reference, and payment proof fields.
 */
export function ErpSettlementTransferSection<TMode extends string>({
  idPrefix,
  sectionTitle,
  sectionDescription,
  modeAriaLabel,
  modeOptions,
  mode,
  onModeChange,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  dateLabel,
  paymentDate,
  onPaymentDateChange,
  partyField,
  accounts,
  cashBankAccountId,
  onCashBankAccountChange,
  amountLabel,
  amountInputName,
  amountValue,
  onAmountChange,
  showMatchAllocated,
  allocatedTotal,
  onMatchAllocated,
  referenceLabel,
  referencePlaceholder,
  transferReference,
  onTransferReferenceChange,
  paymentProofFile,
  onPaymentProofChange,
  disabled = false,
}: ErpSettlementTransferSectionProps<TMode>) {
  return (
    <ErpSplitFormSection title={sectionTitle} description={sectionDescription}>
      <div className="mb-5 max-w-md">
        <ErpSegmentedControl<TMode>
          id={`${idPrefix}-mode`}
          ariaLabel={modeAriaLabel}
          options={modeOptions}
          value={mode}
          onChange={onModeChange}
          disabled={disabled}
        />
      </div>

      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
          disabled={disabled}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-payment-date`}
          label={dateLabel}
          required
        >
          <ErpInput
            id={`${idPrefix}-payment-date`}
            name="payment_date"
            type="date"
            mono
            required
            value={paymentDate}
            onChange={(e) => onPaymentDateChange(e.target.value)}
            disabled={disabled}
            noMargin
            className={`${ERP_SPLIT_INPUT_CLASS} tabular-nums`}
          />
        </ErpFormField>

        {partyField}

        <ErpFormField
          htmlFor={`${idPrefix}-cash-bank`}
          label="Cash / Bank Account"
          required
        >
          <ErpSelect
            id={`${idPrefix}-cash-bank`}
            name="cash_bank_account_id"
            required
            value={cashBankAccountId}
            onChange={(e) => onCashBankAccountChange(e.target.value)}
            disabled={disabled || accounts.length === 0}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">
              {effectiveBranchId
                ? accounts.length > 0
                  ? "Select Cash/Bank account..."
                  : "No active Cash/Bank accounts in branch"
                : "Select a branch first"}
            </option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({acc.account_type}) — {formatIdr(acc.balance)}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-amount`}
          label={amountLabel}
          required
          labelAction={
            showMatchAllocated && allocatedTotal > 0 ? (
              <ErpTextActionButton onClick={onMatchAllocated} disabled={disabled}>
                Match Allocated ({formatIdr(allocatedTotal)})
              </ErpTextActionButton>
            ) : undefined
          }
        >
          <ErpAffixedInput
            id={`${idPrefix}-amount`}
            name={amountInputName}
            prefix="Rp"
            type="number"
            step="any"
            min="1"
            required
            value={amountValue}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="0"
            disabled={disabled}
            containerClassName="mt-1.5 h-10 border-line-strong/80 px-3 shadow-2xs"
            className="text-[13px]"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-reference`}
          label={referenceLabel}
          required
          className="sm:col-span-2"
        >
          <ErpInput
            id={`${idPrefix}-reference`}
            name="transfer_reference"
            type="text"
            mono
            required
            maxLength={120}
            value={transferReference}
            onChange={(e) => onTransferReferenceChange(e.target.value)}
            placeholder={referencePlaceholder}
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <div className="sm:col-span-2 pt-1">
          <ErpPaymentProofField
            id={`${idPrefix}-payment-proof`}
            file={paymentProofFile}
            onChange={onPaymentProofChange}
            disabled={disabled}
          />
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
