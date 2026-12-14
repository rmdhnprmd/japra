"use client";

import type {
  CashBankAccountDto,
  CustomerDto,
  CustomerReceiptContextOrderDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle, CheckCircle2, Landmark } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import type { ReceiptCreateMode } from "./receiptFormUtils";

interface ReceiptSummarySidebarProps {
  mode: ReceiptCreateMode;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedCustomer: CustomerDto | null;
  selectedAccount: CashBankAccountDto | null;
  selectedOrder: CustomerReceiptContextOrderDto | null;
  paymentDate: string;
  transferReference: string;
  receivedAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocatedCount: number;
  allocationExceedsReceipt: boolean;
  hasInvoiceExceedingBalance: boolean;
  needsOverpaymentConfirmation: boolean;
  settlementWithoutAllocations: boolean;
  confirmOverpayment: boolean;
  onConfirmOverpaymentChange: (checked: boolean) => void;
  completedRequired: number;
  totalRequired: number;
  canSubmit: boolean;
  submitting: boolean;
}

/**
 * Right-hand sticky Quiet Luxury GL preview and posting control rail for
 * `/sales/receipts/create`, built on `ErpDocumentSummaryRail`.
 */
export function ReceiptSummarySidebar({
  mode,
  branch,
  selectedCustomer,
  selectedAccount,
  selectedOrder,
  paymentDate,
  transferReference,
  receivedAmount,
  allocatedTotal,
  unallocatedAmount,
  allocatedCount,
  allocationExceedsReceipt,
  hasInvoiceExceedingBalance,
  needsOverpaymentConfirmation,
  settlementWithoutAllocations,
  confirmOverpayment,
  onConfirmOverpaymentChange,
  completedRequired,
  totalRequired,
  canSubmit,
  submitting,
}: ReceiptSummarySidebarProps) {
  const showConfirmationPrompt =
    needsOverpaymentConfirmation ||
    (settlementWithoutAllocations && receivedAmount > 0);

  const itemsSummary =
    mode === "deposit"
      ? selectedOrder
        ? `Deposit for ${selectedOrder.so_number}`
        : "Unlinked Customer Deposit (DP)"
      : `${allocatedCount} ${allocatedCount === 1 ? "invoice" : "invoices"} allocated`;

  const draftText = allocationExceedsReceipt
    ? "Over-allocated"
    : hasInvoiceExceedingBalance
      ? "Exceeds open AR"
      : showConfirmationPrompt && !confirmOverpayment
        ? "Confirmation needed"
        : `Draft · ${completedRequired}/${totalRequired} required`;

  const extraContent =
    allocationExceedsReceipt ||
    hasInvoiceExceedingBalance ||
    showConfirmationPrompt ? (
      <div className="space-y-3">
        {allocationExceedsReceipt ? (
          <ErpGovernanceNote
            icon={AlertTriangle}
            tone="danger"
            title="Allocation Exceeds Transfer"
          >
            Allocated invoice sum ({formatIdr(allocatedTotal)}) exceeds gross
            transfer ({formatIdr(receivedAmount)}). Reduce allocations or
            increase the received amount.
          </ErpGovernanceNote>
        ) : null}

        {hasInvoiceExceedingBalance ? (
          <ErpGovernanceNote
            icon={AlertTriangle}
            tone="danger"
            title="Invoice Balance Exceeded"
          >
            One or more invoice allocations exceed that invoice&apos;s
            remaining open AR balance.
          </ErpGovernanceNote>
        ) : null}

        {needsOverpaymentConfirmation ? (
          <div className="space-y-2.5">
            <ErpGovernanceNote
              icon={AlertTriangle}
              tone="warning"
              title="Unallocated Credit Surplus"
            >
              Unallocated surplus of{" "}
              <span className="font-mono font-semibold text-ink">
                {formatIdr(unallocatedAmount)}
              </span>{" "}
              will be credited to Customer Liability (2115).
            </ErpGovernanceNote>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-xs text-ink transition hover:border-line-strong">
              <ErpCheckbox
                checked={confirmOverpayment}
                disabled={submitting}
                onChange={(e) => onConfirmOverpaymentChange(e.target.checked)}
              />
              <span>
                Confirm recording {formatIdr(unallocatedAmount)} surplus into
                Customer Credit (2115)
              </span>
            </label>
          </div>
        ) : null}

        {settlementWithoutAllocations && receivedAmount > 0 ? (
          <div className="space-y-2.5">
            <ErpGovernanceNote
              icon={AlertTriangle}
              tone="warning"
              title="No Invoices Allocated"
            >
              No invoices selected. Either allocate an invoice or confirm
              recording the full{" "}
              <span className="font-mono font-semibold text-ink">
                {formatIdr(receivedAmount)}
              </span>{" "}
              as a Customer Deposit (2115).
            </ErpGovernanceNote>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-xs text-ink transition hover:border-line-strong">
              <ErpCheckbox
                checked={confirmOverpayment}
                disabled={submitting}
                onChange={(e) => onConfirmOverpaymentChange(e.target.checked)}
              />
              <span>
                Record as Customer Deposit (2115) without invoice allocations
              </span>
            </label>
          </div>
        ) : null}
      </div>
    ) : undefined;

  return (
    <ErpDocumentSummaryRail
      title="Receipt Summary"
      statusLabel={
        mode === "deposit"
          ? "Pre-invoice advance into Liability 2115"
          : "Live GL preview · updates as you allocate"
      }
      ready={canSubmit}
      readyText="Ready to post"
      draftText={draftText}
      totalLabel="Gross Transfer Received"
      totals={{
        subtotal: receivedAmount,
        discount: 0,
        tax: 0,
        total: receivedAmount,
      }}
      itemsSummary={itemsSummary}
      breakdownRows={[
        {
          label: "DR Cash / Bank",
          value: formatIdr(receivedAmount),
          tone: receivedAmount > 0 ? "default" : "muted",
        },
        {
          label: "CR 1120 AR Allocated",
          value: formatIdr(allocatedTotal),
          tone: allocatedTotal > 0 ? "positive" : "muted",
        },
        {
          label: "CR 2115 Credit / Deposit",
          value: formatIdr(unallocatedAmount),
          tone: unallocatedAmount > 0 ? "warning" : "muted",
        },
      ]}
      rows={[
        {
          label: "Branch",
          value: branch ? branch.name : "—",
        },
        {
          label: "Customer",
          value: selectedCustomer ? selectedCustomer.name : "Not selected",
          avatar: selectedCustomer
            ? {
                src: selectedCustomer.avatar_data_url,
                name: selectedCustomer.name,
              }
            : undefined,
        },
        {
          label: "Cash / Bank",
          value: selectedAccount ? selectedAccount.name : "—",
        },
        {
          label: "Value Date",
          mono: true,
          value: paymentDate || "—",
        },
        {
          label: "Reference",
          mono: true,
          value: transferReference.trim() || "—",
        },
      ]}
      extraContent={extraContent}
      governance={{
        icon: Landmark,
        title: "Strict SoD Enforced",
        description:
          "Self-verification of invoices you created or orders you approved under Strict SoD is automatically blocked.",
      }}
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: CheckCircle2,
        label:
          mode === "deposit"
            ? "Post Customer Deposit (DP)"
            : "Post Receipt & Allocations",
        pendingLabel: "Posting Receipt...",
        isPending: submitting,
      }}
      cancelHref="/sales/receipts"
      cancelLabel="Cancel & Return to Receipts"
    />
  );
}
