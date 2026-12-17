"use client";

import type {
  CustomerCreditSourceDto,
  CustomerOpenInvoiceForCreditDto,
} from "@japra/api-contract";
import { useMemo } from "react";
import {
  ErpApplyCreditModal,
  type ErpApplyCreditDocument,
} from "@/components/erp/shared/documents/ErpApplyCreditModal";

interface CustomerApplyCreditModalProps {
  open: boolean;
  customerName: string;
  availableCredit: number;
  sources?: CustomerCreditSourceDto[];
  openInvoices: CustomerOpenInvoiceForCreditDto[];
  fixedInvoice?: CustomerOpenInvoiceForCreditDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onApply: (payload: {
    invoiceId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }) => Promise<boolean>;
}

function toCreditDocument(
  invoice: CustomerOpenInvoiceForCreditDto,
): ErpApplyCreditDocument {
  return {
    id: invoice.id,
    branch_id: invoice.branch_id,
    branch_name: invoice.branch_name,
    remaining_balance: invoice.remaining_balance,
    documentNumber: invoice.invoice_number,
  };
}

export function CustomerApplyCreditModal({
  open,
  customerName,
  availableCredit,
  sources,
  openInvoices,
  fixedInvoice = null,
  submitting,
  errorMessage,
  onClose,
  onApply,
}: CustomerApplyCreditModalProps) {
  const documents = useMemo(
    () => openInvoices.map(toCreditDocument),
    [openInvoices],
  );
  const fixedDocument = useMemo(
    () => (fixedInvoice ? toCreditDocument(fixedInvoice) : null),
    [fixedInvoice],
  );

  return (
    <ErpApplyCreditModal
      open={open}
      title="Apply Customer Credit (2115)"
      titleId="apply-customer-credit-modal-title"
      subtitle={`Offset open Accounts Receivable (1120) for ${customerName}.`}
      availableCredit={availableCredit}
      sources={sources}
      documents={documents}
      fixedDocument={fixedDocument}
      availableCreditLabel="Branch Credit Available (2115)"
      openBalanceLabel="Invoice Open AR (1120)"
      selectId="apply-credit-invoice"
      selectLabel="Target Open Invoice"
      emptyDocumentsLabel="No open invoices available"
      fixedDocumentLabel="Target Invoice: "
      amountInputId="apply-credit-amount"
      amountStep="1000"
      dateInputId="apply-credit-date"
      notesInputId="apply-credit-notes"
      notesPlaceholder="Optional note referencing customer instruction..."
      dirtyCleanLabel="Select invoice and amount"
      dirtyIncompleteLabel="No matching branch credit or open AR"
      glPostingNotice={
        <>
          Consumes oldest 2115 credit sources in this branch first (FIFO) and posts{" "}
          <span className="font-mono text-ink">DR 2115 / CR 1120</span> without moving cash.
        </>
      }
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onApply={({ documentId, branchId, amount, applicationDate, notes }) =>
        onApply({
          invoiceId: documentId,
          branchId,
          amount,
          applicationDate,
          notes,
        })
      }
    />
  );
}
