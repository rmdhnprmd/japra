"use client";

import type { CashBankAccountDto, SupplierDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import { ErpAffixedInput, ErpFormField, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import type { ActiveModuleBranch, EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import type { ApPaymentCreateMode } from "./apPaymentUtils";

interface ApPaymentTransferSectionProps {
  idPrefix: string;
  mode: ApPaymentCreateMode;
  onModeChange: (mode: ApPaymentCreateMode) => void;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  onSupplierChange: (supplierId: string) => void;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  onCashBankAccountChange: (accountId: string) => void;
  paymentDate: string;
  onPaymentDateChange: (value: string) => void;
  paidAmountInput: string;
  onPaidAmountChange: (value: string) => void;
  allocatedTotal: number;
  onMatchAllocated: () => void;
  transferReference: string;
  onTransferReferenceChange: (value: string) => void;
  paymentProofFile: File | null;
  onPaymentProofChange: (file: File | null) => void;
  disabled?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{ value: ApPaymentCreateMode; label: string }> = [
  { value: "settlement", label: "Bill Settlement" },
  { value: "deposit", label: "Supplier Deposit (DP)" },
];

export function ApPaymentTransferSection(props: ApPaymentTransferSectionProps) {
  const {
    idPrefix, mode, onModeChange, isAllBranchesScope, branches, effectiveBranchId,
    effectiveBranch, onBranchChange, suppliers, supplierId, selectedSupplier,
    onSupplierChange, accounts, cashBankAccountId, onCashBankAccountChange,
    paymentDate, onPaymentDateChange, paidAmountInput, onPaidAmountChange,
    allocatedTotal, onMatchAllocated, transferReference, onTransferReferenceChange,
    paymentProofFile, onPaymentProofChange, disabled = false,
  } = props;

  return (
    <ErpSplitFormSection
      title="Disbursement Mode & Transfer Details"
      description="Choose whether this payment settles open AP bills now or enters Supplier Credit Receivable (1125) as a supplier advance (DP PO)."
    >
      <div className="mb-5 max-w-md">
        <ErpSegmentedControl<ApPaymentCreateMode>
          id={`${idPrefix}-mode`}
          ariaLabel="AP Payment mode"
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

        <ErpFormField htmlFor={`${idPrefix}-payment-date`} label="Payment Date" required>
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

        <PurchasingSupplierField
          idPrefix={idPrefix}
          variant="sheet"
          suppliers={suppliers}
          supplierId={supplierId}
          selectedSupplier={selectedSupplier}
          onSupplierChange={onSupplierChange}
          disabled={disabled}
        />

        <ErpFormField htmlFor={`${idPrefix}-cash-bank`} label="Cash / Bank Account" required>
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
                ? accounts.length > 0 ? "Select Cash/Bank account..." : "No active Cash/Bank accounts in branch"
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
          label="Gross Amount Disbursed"
          required
          labelAction={
            mode === "settlement" && allocatedTotal > 0 ? (
              <button
                type="button"
                onClick={onMatchAllocated}
                disabled={disabled}
                className="cursor-pointer text-[11px] font-medium text-accent hover:underline disabled:opacity-50"
              >
                Match Allocated ({formatIdr(allocatedTotal)})
              </button>
            ) : undefined
          }
        >
          <ErpAffixedInput
            id={`${idPrefix}-amount`}
            name="paid_amount"
            prefix="Rp"
            type="number"
            step="any"
            min="1"
            required
            value={paidAmountInput}
            onChange={(e) => onPaidAmountChange(e.target.value)}
            placeholder="0"
            disabled={disabled}
            containerClassName="mt-1.5 h-10 border-line-strong/80 px-3 shadow-2xs"
            className="text-[13px]"
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-reference`} label="Bank Transfer / Voucher Reference" required className="sm:col-span-2">
          <ErpInput
            id={`${idPrefix}-reference`}
            name="transfer_reference"
            type="text"
            mono
            required
            maxLength={120}
            value={transferReference}
            onChange={(e) => onTransferReferenceChange(e.target.value)}
            placeholder="e.g. BCA-AP-20261214-001"
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <div className="sm:col-span-2 pt-1">
          <ErpPaymentProofField id={`${idPrefix}-payment-proof`} file={paymentProofFile} onChange={onPaymentProofChange} disabled={disabled} />
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
