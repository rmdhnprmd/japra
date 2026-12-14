"use client";

import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ReceiptAllocationSection } from "./ReceiptAllocationSection";
import { ReceiptSummarySidebar } from "./ReceiptSummarySidebar";
import { ReceiptTransferSection } from "./ReceiptTransferSection";
import { useCreateCustomerReceiptForm } from "./useCreateCustomerReceiptForm";

const ID_PREFIX = "create-receipt";

function CreateCustomerReceiptContent() {
  const form = useCreateCustomerReceiptForm();
  const { branchScope } = form;

  return (
    <ErpSplitCreateShell
      title="Record Customer Receipt / Deposit"
      description="Allocate a single bank transfer across multiple open invoices or record a pre-invoice customer deposit (Uang Muka / DP) into Liability 2115."
      backHref="/sales/receipts"
      backLabel="Back to Receipts"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading customers and branch Cash/Bank accounts..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <ReceiptTransferSection
            idPrefix={ID_PREFIX}
            mode={form.mode}
            onModeChange={form.handleModeChange}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            branches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            customers={form.customers}
            customerId={form.customerId}
            selectedCustomer={form.selectedCustomer}
            onCustomerChange={form.setCustomerId}
            accounts={form.accounts}
            cashBankAccountId={form.cashBankAccountId}
            onCashBankAccountChange={form.setCashBankAccountId}
            paymentDate={form.paymentDate}
            onPaymentDateChange={form.setPaymentDate}
            receivedAmountInput={form.receivedAmountInput}
            onReceivedAmountChange={form.handleReceivedAmountChange}
            allocatedTotal={form.allocatedTotal}
            onMatchAllocated={form.fillTotalFromAllocations}
            transferReference={form.transferReference}
            onTransferReferenceChange={form.setTransferReference}
            paymentProofFile={form.paymentProofFile}
            onPaymentProofChange={form.setPaymentProofFile}
            disabled={form.submitting}
          />

          <ReceiptAllocationSection
            idPrefix={ID_PREFIX}
            mode={form.mode}
            onSwitchToDeposit={() => form.handleModeChange("deposit")}
            effectiveBranchId={branchScope.effectiveBranchId}
            customerId={form.customerId}
            loadingContext={form.loadingContext}
            openInvoices={form.openInvoices}
            activeOrders={form.activeOrders}
            salesOrderId={form.salesOrderId}
            onSalesOrderChange={form.setSalesOrderId}
            allocationsMap={form.allocationsMap}
            receivedAmount={form.receivedAmount}
            allocatedTotal={form.allocatedTotal}
            unallocatedAmount={form.unallocatedAmount}
            allocationExceedsReceipt={form.allocationExceedsReceipt}
            onToggleInvoice={form.toggleInvoiceAllocation}
            onSetInvoiceAmount={form.setInvoiceAllocation}
            onFillInvoiceFull={form.fillInvoiceFull}
            onAutoAllocateFifo={form.autoAllocateFifo}
            onClearAllocations={form.clearAllocations}
            disabled={form.submitting}
          />

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Notes & Reconciliation Remarks"
            description="Optional internal remarks attached to the AR receipt and journal."
            label="Notes"
            placeholder="e.g. Lump-sum transfer covering monthly billing batch or 30% DP..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <ReceiptSummarySidebar
          mode={form.mode}
          branch={branchScope.effectiveBranch}
          selectedCustomer={form.selectedCustomer}
          selectedAccount={form.selectedAccount}
          selectedOrder={form.selectedOrder}
          paymentDate={form.paymentDate}
          transferReference={form.transferReference}
          receivedAmount={form.receivedAmount}
          allocatedTotal={form.allocatedTotal}
          unallocatedAmount={form.unallocatedAmount}
          allocatedCount={form.parsedAllocations.length}
          allocationExceedsReceipt={form.allocationExceedsReceipt}
          hasInvoiceExceedingBalance={form.hasInvoiceExceedingBalance}
          needsOverpaymentConfirmation={form.needsOverpaymentConfirmation}
          settlementWithoutAllocations={form.settlementWithoutAllocations}
          confirmOverpayment={form.confirmOverpayment}
          onConfirmOverpaymentChange={form.setConfirmOverpayment}
          completedRequired={form.completedRequired}
          totalRequired={form.totalRequired}
          canSubmit={form.canSubmit}
          submitting={form.submitting}
        />
      }
    />
  );
}

export function CreateCustomerReceiptWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading receipt workspace...">
      <CreateCustomerReceiptContent />
    </ErpSuspenseBoundary>
  );
}
