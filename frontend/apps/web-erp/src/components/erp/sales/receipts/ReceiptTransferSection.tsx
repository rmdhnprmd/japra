"use client";

import type { CashBankAccountDto, CustomerDto } from "@japra/api-contract";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
import { ErpSettlementTransferSection } from "@/components/erp/shared/documents/ErpSettlementTransferSection";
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
    <ErpSettlementTransferSection<ReceiptCreateMode>
      idPrefix={idPrefix}
      sectionTitle="Receipt Mode & Transfer Details"
      sectionDescription="Choose whether this transfer settles open invoices now or enters Customer Credit Liability (2115) as an advance deposit."
      modeAriaLabel="Receipt mode"
      modeOptions={MODE_OPTIONS}
      mode={mode}
      onModeChange={onModeChange}
      isAllBranchesScope={isAllBranchesScope}
      branches={branches}
      effectiveBranchId={effectiveBranchId}
      effectiveBranch={effectiveBranch}
      onBranchChange={onBranchChange}
      dateLabel="Receipt / Value Date"
      paymentDate={paymentDate}
      onPaymentDateChange={onPaymentDateChange}
      partyField={
        <SalesCustomerField
          idPrefix={idPrefix}
          variant="sheet"
          customers={customers}
          customerId={customerId}
          selectedCustomer={selectedCustomer}
          onCustomerChange={onCustomerChange}
          disabled={disabled}
        />
      }
      accounts={accounts}
      cashBankAccountId={cashBankAccountId}
      onCashBankAccountChange={onCashBankAccountChange}
      amountLabel="Gross Amount Received"
      amountInputName="received_amount"
      amountValue={receivedAmountInput}
      onAmountChange={onReceivedAmountChange}
      showMatchAllocated={mode === "settlement"}
      allocatedTotal={allocatedTotal}
      onMatchAllocated={onMatchAllocated}
      referenceLabel="Bank Transfer / Mutasi Reference"
      referencePlaceholder="e.g. BCA-TRF-20261209-001"
      transferReference={transferReference}
      onTransferReferenceChange={onTransferReferenceChange}
      paymentProofFile={paymentProofFile}
      onPaymentProofChange={onPaymentProofChange}
      disabled={disabled}
    />
  );
}
