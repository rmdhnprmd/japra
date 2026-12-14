"use client";

import type { RefObject } from "react";
import { CustomerApplyCreditModal } from "@/components/erp/sales/customers/CustomerApplyCreditModal";
import {
  buildSalesInvoiceCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { SalesInvoicePrintModal } from "./SalesInvoicePrintModal";
import { SalesInvoiceEscalationModal } from "./SalesInvoicesList";
import type { useSalesInvoiceDetail } from "./useSalesInvoiceDetail";

type SalesInvoiceDetailViewModel = ReturnType<typeof useSalesInvoiceDetail>;

export function SalesInvoiceDetailModals({
  vm,
  actionsTriggerRef,
  escalateModalOpen,
  escalateFromMenu,
  onCloseEscalateModal,
  onConfirmEscalation,
}: {
  vm: SalesInvoiceDetailViewModel;
  actionsTriggerRef: RefObject<HTMLButtonElement | null>;
  escalateModalOpen: boolean;
  escalateFromMenu: boolean;
  onCloseEscalateModal: () => void;
  onConfirmEscalation: (allowOverpayment?: boolean) => void;
}) {
  const { invoice } = vm;

  return (
    <>
      <SalesInvoicePrintModal
        open={vm.printTarget.open}
        invoice={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
        returnFocusRef={actionsTriggerRef}
      />

      <SalesDraftCancelModal
        open={vm.cancelModalOpen}
        summary={buildSalesInvoiceCancelSummary(invoice)}
        submitting={vm.submitting}
        errorMessage={vm.cancelError}
        onClose={vm.closeCancelModal}
        onConfirm={vm.handleCancelInvoice}
        returnFocusRef={actionsTriggerRef}
      />

      <SalesInvoiceEscalationModal
        open={escalateModalOpen && Boolean(invoice)}
        invoiceNumber={invoice?.invoice_number ?? ""}
        customerName={invoice?.customer_name ?? "Customer"}
        remainingBalance={invoice?.remaining_balance ?? 0}
        pendingCreditNotesAmount={invoice?.pending_credit_notes_amount}
        pendingCreditNotesCount={invoice?.pending_credit_notes_count}
        accounts={vm.accounts}
        cashBankAccountId={vm.cashBankAccountId}
        payAmount={vm.payAmount}
        transferRef={vm.transferRef}
        paymentProofFile={vm.paymentProofFile}
        submitting={vm.submitting}
        onAccountChange={vm.setCashBankAccountId}
        onAmountChange={vm.setPayAmount}
        onTransferRefChange={vm.setTransferRef}
        onPaymentProofChange={vm.setPaymentProofFile}
        onClose={onCloseEscalateModal}
        onConfirm={onConfirmEscalation}
        returnFocusRef={escalateFromMenu ? actionsTriggerRef : undefined}
      />

      {invoice ? (
        <CustomerApplyCreditModal
          open={vm.applyCreditModalOpen}
          customerName={invoice.customer_name ?? "Customer"}
          availableCredit={invoice.customer_available_credit ?? 0}
          openInvoices={[]}
          fixedInvoice={{
            id: invoice.id,
            invoice_number: invoice.invoice_number,
            status: invoice.status,
            branch_id: invoice.branch_id,
            branch_name: invoice.branch_name ?? null,
            total_amount: invoice.total_amount,
            remaining_balance: invoice.remaining_balance,
            due_date: invoice.due_date,
          }}
          submitting={vm.submitting}
          onClose={() => vm.setApplyCreditModalOpen(false)}
          onApply={vm.handleApplyCredit}
        />
      ) : null}
    </>
  );
}
