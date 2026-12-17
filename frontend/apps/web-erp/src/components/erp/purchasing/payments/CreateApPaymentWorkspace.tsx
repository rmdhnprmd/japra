"use client";

import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { PurchasingWithholdingSection } from "@/components/erp/purchasing/shared/PurchasingWithholdingSection";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ApPaymentAllocationSection } from "./ApPaymentAllocationSection";
import { ApPaymentSummarySidebar } from "./ApPaymentSummarySidebar";
import { ApPaymentTransferSection } from "./ApPaymentTransferSection";
import { useCreateApPaymentForm } from "./useCreateApPaymentForm";

const ID_PREFIX = "create-ap-payment";

function CreateApPaymentContent() {
  const form = useCreateApPaymentForm();
  const { branchScope } = form;

  return (
    <ErpSplitCreateShell
      title="Record AP Payment / Supplier Deposit"
      description="Disburse one or multiple open supplier bills from Cash/Bank or record a pre-bill supplier advance (DP PO) into Credit Receivable (1125)."
      backHref="/purchasing/payments"
      backLabel="Back to AP Payments"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and branch Cash/Bank accounts..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <ApPaymentTransferSection
            idPrefix={ID_PREFIX}
            mode={form.mode}
            onModeChange={form.handleModeChange}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            branches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            suppliers={form.suppliers}
            supplierId={form.supplierId}
            selectedSupplier={form.selectedSupplier}
            onSupplierChange={form.setSupplierId}
            accounts={form.accounts}
            cashBankAccountId={form.cashBankAccountId}
            onCashBankAccountChange={form.setCashBankAccountId}
            paymentDate={form.paymentDate}
            onPaymentDateChange={form.setPaymentDate}
            paidAmountInput={form.paidAmountInput}
            onPaidAmountChange={form.handlePaidAmountChange}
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
            description="Set payment currency and settlement rate; differences vs supplier bill rate post automatically to Realized FX Gain/Loss."
          >
            <CurrencyRateSelector
              idPrefix={`${ID_PREFIX}-fx`}
              currencyCode={form.currencyCode}
              exchangeRate={form.exchangeRate}
              transactionDate={form.paymentDate}
              foreignTotal={form.paidAmount}
              onChange={({ currencyCode, exchangeRate }) => {
                form.setCurrencyCode(currencyCode);
                form.setExchangeRate(exchangeRate);
              }}
            />
          </ErpSplitFormSection>

          <ApPaymentAllocationSection
            idPrefix={ID_PREFIX}
            mode={form.mode}
            onSwitchToDeposit={() => form.handleModeChange("deposit")}
            effectiveBranchId={branchScope.effectiveBranchId}
            supplierId={form.supplierId}
            loadingContext={form.loadingContext}
            openBills={form.openBills}
            activeOrders={form.activeOrders}
            purchaseOrderId={form.purchaseOrderId}
            onPurchaseOrderChange={form.setPurchaseOrderId}
            allocationsMap={form.allocationsMap}
            paidAmount={form.paidAmount}
            allocatedTotal={form.allocatedTotal}
            unallocatedAmount={form.unallocatedAmount}
            allocationExceedsPayment={form.allocationExceedsPayment}
            onToggleBill={form.toggleBillAllocation}
            onSetBillAmount={form.setBillAllocation}
            onFillBillFull={form.fillBillFull}
            onAutoAllocateFifo={form.autoAllocateFifo}
            onClearAllocations={form.clearAllocations}
            disabled={form.submitting}
          />

          {form.mode === "settlement" ? (
            <PurchasingWithholdingSection
              idPrefix={`${ID_PREFIX}-pph`}
              title="Payment-Time PPh Withholding (If Not Deducted on Bill)"
              description="Deducts PPh 23 / 4(2) / 22 at AP disbursement; reduces Cash/Bank outflow while settling full allocated bill AP."
              hasNpwp={Boolean(form.selectedSupplier?.tax_id_npwp?.trim())}
              supplierNpwp={form.selectedSupplier?.tax_id_npwp}
              defaultDpp={form.defaultPphDpp}
              grossAmount={form.allocatedTotal > 0 ? form.allocatedTotal : form.paidAmount + form.pphWithheldAmount}
              value={form.pph}
              onChange={form.setPph}
              disabled={form.submitting}
              netLabel="Net Cash / Bank Paid"
            />
          ) : null}

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Disbursement Notes & Remarks"
            description="Optional internal remarks attached to this AP payment voucher and journal entry."
            label="Notes"
            placeholder="e.g. Monthly vendor settlement batch or 30% PO down payment..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <ApPaymentSummarySidebar
          mode={form.mode}
          branch={branchScope.effectiveBranch}
          selectedSupplier={form.selectedSupplier}
          selectedAccount={form.selectedAccount}
          selectedOrder={form.selectedOrder}
          availableCreditBalance={form.availableCreditBalance}
          paymentDate={form.paymentDate}
          transferReference={form.transferReference}
          paidAmount={form.paidAmount}
          allocatedTotal={form.allocatedTotal}
          unallocatedAmount={form.unallocatedAmount}
          allocatedCount={form.parsedAllocations.length}
          allocationExceedsPayment={form.allocationExceedsPayment}
          hasBillExceedingBalance={form.hasBillExceedingBalance}
          bankBalanceExceeded={form.bankBalanceExceeded}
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

export function CreateApPaymentWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading AP payment workspace...">
      <CreateApPaymentContent />
    </ErpSuspenseBoundary>
  );
}
