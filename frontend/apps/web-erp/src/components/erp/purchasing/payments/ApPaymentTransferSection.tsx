"use client";

import type { CashBankAccountDto, SupplierDto } from "@japra/api-contract";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import { ErpSettlementTransferSection } from "@/components/erp/shared/documents/ErpSettlementTransferSection";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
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
    idPrefix,
    mode,
    onModeChange,
    isAllBranchesScope,
    branches,
    effectiveBranchId,
    effectiveBranch,
    onBranchChange,
    suppliers,
    supplierId,
    selectedSupplier,
    onSupplierChange,
    accounts,
    cashBankAccountId,
    onCashBankAccountChange,
    paymentDate,
    onPaymentDateChange,
    paidAmountInput,
    onPaidAmountChange,
    allocatedTotal,
    onMatchAllocated,
    transferReference,
    onTransferReferenceChange,
    paymentProofFile,
    onPaymentProofChange,
    disabled = false,
  } = props;

  return (
    <ErpSettlementTransferSection<ApPaymentCreateMode>
      idPrefix={idPrefix}
      sectionTitle="Disbursement Mode & Transfer Details"
      sectionDescription="Choose whether this payment settles open AP bills now or enters Supplier Credit Receivable (1125) as a supplier advance (DP PO)."
      modeAriaLabel="AP Payment mode"
      modeOptions={MODE_OPTIONS}
      mode={mode}
      onModeChange={onModeChange}
      isAllBranchesScope={isAllBranchesScope}
      branches={branches}
      effectiveBranchId={effectiveBranchId}
      effectiveBranch={effectiveBranch}
      onBranchChange={onBranchChange}
      dateLabel="Payment Date"
      paymentDate={paymentDate}
      onPaymentDateChange={onPaymentDateChange}
      partyField={
        <PurchasingSupplierField
          idPrefix={idPrefix}
          variant="sheet"
          suppliers={suppliers}
          supplierId={supplierId}
          selectedSupplier={selectedSupplier}
          onSupplierChange={onSupplierChange}
          disabled={disabled}
        />
      }
      accounts={accounts}
      cashBankAccountId={cashBankAccountId}
      onCashBankAccountChange={onCashBankAccountChange}
      amountLabel="Gross Amount Disbursed"
      amountInputName="paid_amount"
      amountValue={paidAmountInput}
      onAmountChange={onPaidAmountChange}
      showMatchAllocated={mode === "settlement"}
      allocatedTotal={allocatedTotal}
      onMatchAllocated={onMatchAllocated}
      referenceLabel="Bank Transfer / Voucher Reference"
      referencePlaceholder="e.g. BCA-AP-20261214-001"
      transferReference={transferReference}
      onTransferReferenceChange={onTransferReferenceChange}
      paymentProofFile={paymentProofFile}
      onPaymentProofChange={onPaymentProofChange}
      disabled={disabled}
    />
  );
}
