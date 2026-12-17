"use client";

import type {
  SupplierCreditSourceDto,
  SupplierOpenBillForCreditDto,
} from "@japra/api-contract";
import { useMemo } from "react";
import {
  ErpApplyCreditModal,
  type ErpApplyCreditDocument,
} from "@/components/erp/shared/documents/ErpApplyCreditModal";

interface SupplierApplyCreditModalProps {
  open: boolean;
  supplierName: string;
  availableCredit: number;
  sources?: SupplierCreditSourceDto[];
  openBills: SupplierOpenBillForCreditDto[];
  fixedBill?: SupplierOpenBillForCreditDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onApply: (payload: {
    billId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }) => Promise<boolean>;
}

function toCreditDocument(bill: SupplierOpenBillForCreditDto): ErpApplyCreditDocument {
  return {
    id: bill.id,
    branch_id: bill.branch_id,
    branch_name: bill.branch_name,
    remaining_balance: bill.remaining_balance,
    documentNumber: bill.bill_number,
  };
}

export function SupplierApplyCreditModal({
  open,
  supplierName,
  availableCredit,
  sources,
  openBills,
  fixedBill = null,
  submitting,
  errorMessage,
  onClose,
  onApply,
}: SupplierApplyCreditModalProps) {
  const documents = useMemo(() => openBills.map(toCreditDocument), [openBills]);
  const fixedDocument = useMemo(
    () => (fixedBill ? toCreditDocument(fixedBill) : null),
    [fixedBill],
  );

  return (
    <ErpApplyCreditModal
      open={open}
      title="Apply Supplier Credit (1125)"
      titleId="apply-supplier-credit-modal-title"
      subtitle={`Offset open Accounts Payable (2101) for ${supplierName}.`}
      availableCredit={availableCredit}
      sources={sources}
      documents={documents}
      fixedDocument={fixedDocument}
      availableCreditLabel="Branch Credit Available (1125)"
      openBalanceLabel="Bill Open AP (2101)"
      selectId="apply-supplier-credit-bill"
      selectLabel="Target Open Supplier Bill"
      emptyDocumentsLabel="No open supplier bills available"
      fixedDocumentLabel="Target Bill: "
      amountInputId="apply-supplier-credit-amount"
      dateInputId="apply-supplier-credit-date"
      notesInputId="apply-supplier-credit-notes"
      notesPlaceholder="Optional note referencing PO deposit or Debit Note..."
      dirtyCleanLabel="Select bill and amount"
      dirtyIncompleteLabel="No matching branch credit or open AP"
      glPostingNotice={
        <>
          Consumes oldest 1125 credit sources in this branch first (FIFO) and posts{" "}
          <span className="font-mono text-ink">DR 2101 AP / CR 1125 Supplier Credit</span>{" "}
          without moving cash.
        </>
      }
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onApply={({ documentId, branchId, amount, applicationDate, notes }) =>
        onApply({
          billId: documentId,
          branchId,
          amount,
          applicationDate,
          notes,
        })
      }
    />
  );
}
