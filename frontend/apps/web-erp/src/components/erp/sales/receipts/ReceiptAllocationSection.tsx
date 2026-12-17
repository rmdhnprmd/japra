"use client";

import type {
  CustomerReceiptContextOpenInvoiceDto,
  CustomerReceiptContextOrderDto,
} from "@japra/api-contract";
import { FileText, Receipt, RotateCcw, Sparkles } from "lucide-react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ReceiptDepositSection } from "./ReceiptDepositSection";
import { ReceiptSettlementTable } from "./ReceiptSettlementTable";
import type { ReceiptCreateMode } from "./receiptFormUtils";

interface ReceiptAllocationSectionProps {
  idPrefix: string;
  mode: ReceiptCreateMode;
  onSwitchToDeposit: () => void;
  effectiveBranchId: string;
  customerId: string;
  loadingContext: boolean;
  openInvoices: CustomerReceiptContextOpenInvoiceDto[];
  activeOrders: CustomerReceiptContextOrderDto[];
  salesOrderId: string;
  onSalesOrderChange: (salesOrderId: string) => void;
  allocationsMap: Record<string, string>;
  receivedAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocationExceedsReceipt: boolean;
  onToggleInvoice: (
    invoice: CustomerReceiptContextOpenInvoiceDto,
    checked: boolean,
  ) => void;
  onSetInvoiceAmount: (invoiceId: string, raw: string) => void;
  onFillInvoiceFull: (invoice: CustomerReceiptContextOpenInvoiceDto) => void;
  onAutoAllocateFifo: () => void;
  onClearAllocations: () => void;
  disabled?: boolean;
}

/**
 * Mode-aware second section of `/sales/receipts/create`:
 * - Deposit mode: optional Sales Order linkage + Liability 2115 accounting note.
 * - Settlement mode: open AR invoice table with FIFO allocation & progress meter.
 */
export function ReceiptAllocationSection({
  idPrefix,
  mode,
  onSwitchToDeposit,
  effectiveBranchId,
  customerId,
  loadingContext,
  openInvoices,
  activeOrders,
  salesOrderId,
  onSalesOrderChange,
  allocationsMap,
  receivedAmount,
  allocatedTotal,
  unallocatedAmount,
  allocationExceedsReceipt,
  onToggleInvoice,
  onSetInvoiceAmount,
  onFillInvoiceFull,
  onAutoAllocateFifo,
  onClearAllocations,
  disabled = false,
}: ReceiptAllocationSectionProps) {
  if (mode === "deposit") {
    return (
      <ReceiptDepositSection
        idPrefix={idPrefix}
        customerId={customerId}
        loadingContext={loadingContext}
        activeOrders={activeOrders}
        salesOrderId={salesOrderId}
        onSalesOrderChange={onSalesOrderChange}
        disabled={disabled}
      />
    );
  }

  const hasAnyAllocation = allocatedTotal > 0;

  return (
    <ErpSplitFormSection
      title="Allocate Across Open Sales Invoices"
      description="Select one or more open invoices and enter the amount paid toward each. Leave an amount smaller than the transfer only if intentionally recording a 2115 credit surplus."
      actions={
        openInvoices.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {hasAnyAllocation ? (
              <ErpButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearAllocations}
                disabled={disabled}
                className="gap-1.5"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Clear</span>
              </ErpButton>
            ) : null}
            {receivedAmount > 0 ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onAutoAllocateFifo}
                disabled={disabled}
                className="gap-1.5"
              >
                <Sparkles className="size-3.5 text-accent" aria-hidden />
                <span>Auto-Allocate FIFO</span>
              </ErpButton>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {!customerId || !effectiveBranchId ? (
        <ErpEmptyState
          icon={FileText}
          title="Select branch and customer"
          description="Choose a branch and customer above to load open AR invoices eligible for settlement."
          className="py-10"
        />
      ) : loadingContext ? (
        <ErpStatusBox message="Loading open Sales Invoices..." />
      ) : openInvoices.length === 0 ? (
        <ErpEmptyState
          icon={Receipt}
          title="No open AR invoices in this branch"
          description="This customer currently has no unpaid invoices in the selected branch. Switch to Customer Deposit (DP) mode to record an advance into Liability 2115."
          className="py-10"
          actions={
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onSwitchToDeposit}
              disabled={disabled}
            >
              Switch to Customer Deposit (DP)
            </ErpButton>
          }
        />
      ) : (
        <ReceiptSettlementTable
          openInvoices={openInvoices}
          allocationsMap={allocationsMap}
          receivedAmount={receivedAmount}
          allocatedTotal={allocatedTotal}
          unallocatedAmount={unallocatedAmount}
          allocationExceedsReceipt={allocationExceedsReceipt}
          onToggleInvoice={onToggleInvoice}
          onSetInvoiceAmount={onSetInvoiceAmount}
          onFillInvoiceFull={onFillInvoiceFull}
          disabled={disabled}
        />
      )}
    </ErpSplitFormSection>
  );
}
