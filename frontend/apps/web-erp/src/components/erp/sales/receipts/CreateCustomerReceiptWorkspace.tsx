"use client";

import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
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

          <ErpSplitFormSection
            title="Settlement Currency & Exchange Rate"
            description="Set receipt currency and settlement rate; differences vs invoice rate post automatically to Realized FX Gain/Loss."
          >
            <CurrencyRateSelector
              idPrefix={`${ID_PREFIX}-fx`}
              currencyCode={form.currencyCode}
              exchangeRate={form.exchangeRate}
              transactionDate={form.paymentDate}
              foreignTotal={form.receivedAmount}
              onChange={({ currencyCode, exchangeRate }) => {
                form.setCurrencyCode(currencyCode);
                form.setExchangeRate(exchangeRate);
              }}
            />
          </ErpSplitFormSection>

          <ErpSplitFormSection
            title="Customer Withholding Tax (PPh 23 / PPh 4(2))"
            description="Optional. If the customer withheld PPh 23 or PPh 4(2), enter the Bukti Potong details so Prepaid Tax (1152/1153) is balanced against AR."
          >
            <div className="grid gap-4 sm:grid-cols-4">
              <ErpFormField htmlFor={`${ID_PREFIX}-pph-amt`} label="Withheld Amount">
                <ErpInput
                  id={`${ID_PREFIX}-pph-amt`}
                  type="number"
                  min="0"
                  step="any"
                  mono
                  noMargin
                  disabled={form.submitting}
                  className={ERP_SPLIT_INPUT_CLASS}
                  placeholder="0"
                  value={form.pphWithheldInput}
                  onChange={(e) => form.setPphWithheldInput(e.target.value)}
                />
              </ErpFormField>
              <ErpFormField htmlFor={`${ID_PREFIX}-pph-cat`} label="Tax Category">
                <ErpSelect
                  id={`${ID_PREFIX}-pph-cat`}
                  noMargin
                  disabled={form.submitting}
                  className={ERP_SPLIT_INPUT_CLASS}
                  value={form.pphTaxCategory}
                  onChange={(e) => {
                    const cat = e.target.value as "PPH_23" | "PPH_4_2";
                    form.setPphTaxCategory(cat);
                    form.setPphTaxRate(cat === "PPH_23" ? "2" : "10");
                  }}
                >
                  <option value="PPH_23">PPh 23 (Jasa / Sewa)</option>
                  <option value="PPH_4_2">PPh Final 4(2)</option>
                </ErpSelect>
              </ErpFormField>
              <ErpFormField htmlFor={`${ID_PREFIX}-pph-rate`} label="Tax Rate (%)">
                <ErpInput
                  id={`${ID_PREFIX}-pph-rate`}
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  mono
                  noMargin
                  disabled={form.submitting}
                  className={ERP_SPLIT_INPUT_CLASS}
                  value={form.pphTaxRate}
                  onChange={(e) => form.setPphTaxRate(e.target.value)}
                />
              </ErpFormField>
              <ErpFormField htmlFor={`${ID_PREFIX}-pph-cert`} label="Bukti Potong No.">
                <ErpInput
                  id={`${ID_PREFIX}-pph-cert`}
                  mono
                  noMargin
                  maxLength={100}
                  disabled={form.submitting}
                  className={ERP_SPLIT_INPUT_CLASS}
                  placeholder="BP-23-2026-0001"
                  value={form.pphCertificateNumber}
                  onChange={(e) => form.setPphCertificateNumber(e.target.value)}
                />
              </ErpFormField>
            </div>
          </ErpSplitFormSection>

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
