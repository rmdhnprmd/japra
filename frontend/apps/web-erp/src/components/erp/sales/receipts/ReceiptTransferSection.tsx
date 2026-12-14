"use client";

import type { CashBankAccountDto, CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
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
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import type { ReceiptCreateMode } from "./receiptFormUtils";

interface ReceiptTransferSectionProps {
  idPrefix: string;
  mode: ReceiptCreateMode;
  onModeChange: (mode: ReceiptCreateMode) => void;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  onCashBankAccountChange: (accountId: string) => void;
  paymentDate: string;
  onPaymentDateChange: (value: string) => void;
  receivedAmountInput: string;
  onReceivedAmountChange: (value: string) => void;
  allocatedTotal: number;
  onMatchAllocated: () => void;
  transferReference: string;
  onTransferReferenceChange: (value: string) => void;
  paymentProofFile: File | null;
  onPaymentProofChange: (file: File | null) => void;
  disabled?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{
  value: ReceiptCreateMode;
  label: string;
}> = [
  { value: "settlement", label: "Invoice Settlement" },
  { value: "deposit", label: "Customer Deposit (DP)" },
];

/**
 * Primary receipt mode, party, bank account, and transfer details section
 * for `/sales/receipts/create`.
 */
export function ReceiptTransferSection({
  idPrefix,
  mode,
  onModeChange,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  accounts,
  cashBankAccountId,
  onCashBankAccountChange,
  paymentDate,
  onPaymentDateChange,
  receivedAmountInput,
  onReceivedAmountChange,
  allocatedTotal,
  onMatchAllocated,
  transferReference,
  onTransferReferenceChange,
  paymentProofFile,
  onPaymentProofChange,
  disabled = false,
}: ReceiptTransferSectionProps) {
  return (
    <ErpSplitFormSection
      title="Receipt Mode & Transfer Details"
      description="Choose whether this transfer settles open invoices now or enters Customer Credit Liability (2115) as an advance deposit."
    >
      <div className="mb-5 max-w-md">
        <ErpSegmentedControl<ReceiptCreateMode>
          id={`${idPrefix}-mode`}
          ariaLabel="Receipt mode"
          options={MODE_OPTIONS}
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
          label="Receipt / Value Date"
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

        <SalesCustomerField
          idPrefix={idPrefix}
          variant="sheet"
          customers={customers}
          customerId={customerId}
          selectedCustomer={selectedCustomer}
          onCustomerChange={onCustomerChange}
          disabled={disabled}
        />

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
          label="Gross Amount Received"
          required
          labelAction={
            mode === "settlement" && allocatedTotal > 0 ? (
              <button
                type="button"
                onClick={onMatchAllocated}
                disabled={disabled}
                className="cursor-pointer text-[11px] font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                Match Allocated ({formatIdr(allocatedTotal)})
              </button>
            ) : undefined
          }
        >
          <ErpAffixedInput
            id={`${idPrefix}-amount`}
            name="received_amount"
            prefix="Rp"
            type="number"
            step="any"
            min="1"
            required
            value={receivedAmountInput}
            onChange={(e) => onReceivedAmountChange(e.target.value)}
            placeholder="0"
            disabled={disabled}
            containerClassName="mt-1.5 h-10 border-line-strong/80 px-3 shadow-2xs"
            className="text-[13px]"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-reference`}
          label="Bank Transfer / Mutasi Reference"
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
            placeholder="e.g. BCA-TRF-20261209-001"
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
