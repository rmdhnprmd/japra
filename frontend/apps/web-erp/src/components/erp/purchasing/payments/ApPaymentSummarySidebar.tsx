"use client";

import type {
  ApPaymentContextOrderDto,
  CashBankAccountDto,
  SupplierDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { CheckCircle2, Landmark } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { ApPaymentOverpaymentConfirm } from "./ApPaymentOverpaymentConfirm";
import type { ApPaymentCreateMode } from "./apPaymentUtils";

interface ApPaymentSummarySidebarProps {
  mode: ApPaymentCreateMode;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedSupplier: SupplierDto | null;
  selectedAccount: CashBankAccountDto | null;
  selectedOrder: ApPaymentContextOrderDto | null;
  availableCreditBalance: number;
  paymentDate: string;
  transferReference: string;
  paidAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocatedCount: number;
  allocationExceedsPayment: boolean;
  hasBillExceedingBalance: boolean;
  bankBalanceExceeded: boolean;
  needsOverpaymentConfirmation: boolean;
  settlementWithoutAllocations: boolean;
  confirmOverpayment: boolean;
  onConfirmOverpaymentChange: (checked: boolean) => void;
  completedRequired: number;
  totalRequired: number;
  canSubmit: boolean;
  submitting: boolean;
}

export function ApPaymentSummarySidebar(props: ApPaymentSummarySidebarProps) {
  const {
    mode,
    branch,
    selectedSupplier,
    selectedAccount,
    selectedOrder,
    availableCreditBalance,
    paymentDate,
    transferReference,
    paidAmount,
    allocatedTotal,
    unallocatedAmount,
    allocatedCount,
    allocationExceedsPayment,
    hasBillExceedingBalance,
    bankBalanceExceeded,
    needsOverpaymentConfirmation,
    settlementWithoutAllocations,
    confirmOverpayment,
    onConfirmOverpaymentChange,
    completedRequired,
    totalRequired,
    canSubmit,
    submitting,
  } = props;

  const showPrompt =
    needsOverpaymentConfirmation || (settlementWithoutAllocations && paidAmount > 0);
  const itemsSummary =
    mode === "deposit"
      ? selectedOrder
        ? `Deposit for ${selectedOrder.po_number}`
        : "Unlinked Supplier Deposit (DP)"
      : `${allocatedCount} ${allocatedCount === 1 ? "bill" : "bills"} allocated`;

  const draftText = bankBalanceExceeded
    ? "Insufficient balance"
    : allocationExceedsPayment
      ? "Over-allocated"
      : hasBillExceedingBalance
        ? "Exceeds open AP"
        : showPrompt && !confirmOverpayment
          ? "Confirmation needed"
          : `Draft · ${completedRequired}/${totalRequired} required`;

  return (
    <ErpDocumentSummaryRail
      title="AP Payment Summary"
      statusLabel={
        mode === "deposit"
          ? "Supplier advance into Asset 1125"
          : "Live GL preview · updates as you allocate"
      }
      ready={canSubmit}
      readyText="Ready to post"
      draftText={draftText}
      totalLabel="Gross Disbursement"
      totals={{ subtotal: paidAmount, discount: 0, tax: 0, total: paidAmount }}
      itemsSummary={itemsSummary}
      breakdownRows={[
        {
          label: "DR 2101 AP Allocated",
          value: formatIdr(allocatedTotal),
          tone: allocatedTotal > 0 ? "positive" : "muted",
        },
        {
          label: "DR 1125 Supplier Credit",
          value: formatIdr(unallocatedAmount),
          tone: unallocatedAmount > 0 ? "warning" : "muted",
        },
        {
          label: "CR Cash / Bank",
          value: formatIdr(paidAmount),
          tone: paidAmount > 0 ? "default" : "muted",
        },
      ]}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        {
          label: "Supplier",
          value: selectedSupplier ? selectedSupplier.name : "Not selected",
          avatar: selectedSupplier
            ? { src: selectedSupplier.avatar_data_url, name: selectedSupplier.name }
            : undefined,
        },
        {
          label: "Existing 1125 Credit",
          mono: true,
          value: formatIdr(availableCreditBalance),
        },
        { label: "Cash / Bank", value: selectedAccount ? selectedAccount.name : "—" },
        { label: "Payment Date", mono: true, value: paymentDate || "—" },
        { label: "Reference", mono: true, value: transferReference.trim() || "—" },
      ]}
      extraContent={
        <ApPaymentOverpaymentConfirm
          paidAmount={paidAmount}
          allocatedTotal={allocatedTotal}
          unallocatedAmount={unallocatedAmount}
          allocationExceedsPayment={allocationExceedsPayment}
          hasBillExceedingBalance={hasBillExceedingBalance}
          bankBalanceExceeded={bankBalanceExceeded}
          bankBalance={selectedAccount?.balance ?? 0}
          needsOverpaymentConfirmation={needsOverpaymentConfirmation}
          settlementWithoutAllocations={settlementWithoutAllocations}
          confirmOverpayment={confirmOverpayment}
          onConfirmOverpaymentChange={onConfirmOverpaymentChange}
          submitting={submitting}
        />
      }
      governance={{
        icon: Landmark,
        title: "Strict AP SoD Enforced",
        description:
          "Self-disbursement of bills you created or deposits for POs you self-approved under Strict SoD is blocked.",
      }}
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: CheckCircle2,
        label: mode === "deposit" ? "Post Supplier Deposit (DP)" : "Post AP Payment",
        pendingLabel: "Posting AP Payment...",
        isPending: submitting,
      }}
      cancelHref="/purchasing/payments"
      cancelLabel="Cancel & Return to Payments"
    />
  );
}
