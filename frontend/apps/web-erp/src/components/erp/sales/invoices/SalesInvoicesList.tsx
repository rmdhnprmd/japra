"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  ErpDocumentTableList,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type { InvoiceSortKey } from "./useInvoicesArWorkspace";
import { buildSalesTableSortConfig } from "../shared/salesDocumentUtils";
import { buildSalesInvoiceListRows } from "./buildSalesInvoiceListRows";
import { SalesInvoiceEscalationModal } from "./SalesInvoiceEscalationModal";

export { SalesInvoiceEscalationModal };

interface SalesInvoicesListProps {
  invoices: SalesInvoiceDto[];
  isFiltered?: boolean;
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  submitting: boolean;
  downloadingInvoiceId?: string | null;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onIssueInvoice: (inv: SalesInvoiceDto) => void;
  onCancelDraft: (inv: SalesInvoiceDto) => void;
  onVerifyAr: (
    invoiceId: string,
    payload: {
      amount?: number;
      cash_bank_account_id: string;
      transfer_reference: string;
      allow_overpayment?: boolean;
      payment_proof?: File | null;
    },
  ) => Promise<boolean>;
  onRequestFallback: (
    inv: SalesInvoiceDto,
    payload: {
      amount?: number;
      cash_bank_account_id?: string;
      transfer_reference: string;
      allow_overpayment?: boolean;
      payment_proof?: File | null;
    },
  ) => Promise<void>;
  sort?: Omit<ErpDocumentTableSortConfig<InvoiceSortKey>, "columns">;
}

export function SalesInvoicesList({
  invoices,
  isFiltered = false,
  accounts,
  currentUserId,
  canCreateInvoice,
  canVerifyAr,
  submitting,
  downloadingInvoiceId = null,
  onPreviewPrint,
  onDownloadPdf,
  onIssueInvoice,
  onCancelDraft,
  onVerifyAr,
  onRequestFallback,
  sort,
}: SalesInvoicesListProps) {
  const router = useRouter();
  const { context } = useWorkspaceContext();
  const tenantTimezone = context?.tenant?.default_timezone ?? null;
  const canCreateCreditNote = canOperationalMutate(context, "sales.create_order");
  const canRequestFallback =
    canCreateInvoice ||
    canVerifyAr ||
    canOperationalMutate(
      context,
      "sales.create_invoice",
      "sales.verify_ar",
      "approvals.approve_level1",
    );

  const [verifyInvoiceId, setVerifyInvoiceId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [escalateTarget, setEscalateTarget] = useState<SalesInvoiceDto | null>(null);
  const [escalateAccountId, setEscalateAccountId] = useState("");
  const [escalatePayAmount, setEscalatePayAmount] = useState("");
  const [escalateTransferRef, setEscalateTransferRef] = useState("");
  const [escalateProofFile, setEscalateProofFile] = useState<File | null>(null);

  function openEscalateModal(target: SalesInvoiceDto) {
    setEscalateTarget(target);
    setEscalateAccountId(cashBankAccountId || accounts[0]?.id || "");
    setEscalatePayAmount(String(target.remaining_balance));
    setEscalateTransferRef(`AR-REQ-${target.invoice_number}`);
    setEscalateProofFile(null);
  }

  async function handleConfirmEscalate(allowOverpayment = false) {
    if (!escalateTarget) return;
    await onRequestFallback(escalateTarget, {
      amount: escalatePayAmount ? Number(escalatePayAmount) : undefined,
      cash_bank_account_id: escalateAccountId || undefined,
      transfer_reference:
        escalateTransferRef.trim() || `AR-REQ-${escalateTarget.invoice_number}`,
      allow_overpayment: allowOverpayment || undefined,
      payment_proof: escalateProofFile,
    });
    setEscalateTarget(null);
    setEscalateProofFile(null);
  }

  async function handleConfirmVerify(invoiceId: string, allowOverpayment = false) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await onVerifyAr(invoiceId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
      allow_overpayment: allowOverpayment || undefined,
      payment_proof: paymentProofFile,
    });
    if (ok) {
      setVerifyInvoiceId(null);
      setTransferRef("");
      setPaymentProofFile(null);
    }
  }

  function handleToggleVerify(inv: SalesInvoiceDto) {
    setVerifyInvoiceId(verifyInvoiceId === inv.id ? null : inv.id);
    setPayAmount(String(inv.remaining_balance));
    setPaymentProofFile(null);
    if (!cashBankAccountId && accounts[0]) setCashBankAccountId(accounts[0].id);
  }

  const rows = buildSalesInvoiceListRows({
    invoices,
    accounts,
    tenantTimezone,
    currentUserId,
    canCreateInvoice,
    canVerifyAr,
    canCreateCreditNote,
    canRequestFallback,
    submitting,
    downloadingInvoiceId,
    verifyInvoiceId,
    cashBankAccountId,
    payAmount,
    transferRef,
    paymentProofFile,
    onPreviewPrint,
    onDownloadPdf,
    onIssueInvoice,
    onCancelDraft,
    onToggleVerify: handleToggleVerify,
    onRequestFallback: openEscalateModal,
    onCreateCreditNote: (inv) =>
      router.push(`/sales/credit-notes/create?invoice_id=${inv.id}`),
    onAccountChange: setCashBankAccountId,
    onAmountChange: setPayAmount,
    onTransferRefChange: setTransferRef,
    onPaymentProofChange: setPaymentProofFile,
    onConfirmVerify: (invoiceId, allowOverpayment) =>
      void handleConfirmVerify(invoiceId, allowOverpayment),
  });

  return (
    <>
      <ErpDocumentTableList
        rows={rows}
        sort={buildSalesTableSortConfig(sort, "due_date")}
        emptyMessage={
          isFiltered
            ? "No Sales Invoices match the current filter."
            : "No Sales Invoices issued yet."
        }
        documentHeader="Invoice"
        partyHeader="Customer"
        middleHeader="Due Date"
        showPartyAvatar
        showCreatorColumn
      />

      <SalesInvoiceEscalationModal
        open={Boolean(escalateTarget)}
        invoiceNumber={escalateTarget?.invoice_number ?? ""}
        customerName={escalateTarget?.customer_name ?? "Customer"}
        remainingBalance={escalateTarget?.remaining_balance ?? 0}
        pendingCreditNotesAmount={escalateTarget?.pending_credit_notes_amount}
        pendingCreditNotesCount={escalateTarget?.pending_credit_notes_count}
        accounts={accounts}
        cashBankAccountId={escalateAccountId}
        payAmount={escalatePayAmount}
        transferRef={escalateTransferRef}
        paymentProofFile={escalateProofFile}
        submitting={submitting}
        onAccountChange={setEscalateAccountId}
        onAmountChange={setEscalatePayAmount}
        onTransferRefChange={setEscalateTransferRef}
        onPaymentProofChange={setEscalateProofFile}
        onClose={() => setEscalateTarget(null)}
        onConfirm={(allowOverpayment) => void handleConfirmEscalate(Boolean(allowOverpayment))}
      />
    </>
  );
}
